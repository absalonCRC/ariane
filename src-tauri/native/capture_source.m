#import <AppKit/AppKit.h>
#import <ApplicationServices/ApplicationServices.h>
#import <ImageIO/ImageIO.h>
#import <ScreenCaptureKit/ScreenCaptureKit.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>

// Each returned string is owned by the Rust caller.
static char *json(NSDictionary *value) {
    NSData *data = [NSJSONSerialization dataWithJSONObject:value options:0 error:NULL];
    NSString *string = [[NSString alloc] initWithData:data encoding:NSUTF8StringEncoding];
    return string ? strdup(string.UTF8String) : NULL;
}

unsigned ariane_source_permissions(void) {
    return (AXIsProcessTrusted() ? 1u : 0u) | (CGPreflightScreenCaptureAccess() ? 2u : 0u);
}

static CGWindowID frontWindow(pid_t pid) {
    if (!CGPreflightScreenCaptureAccess()) return kCGNullWindowID;
    NSArray<NSDictionary *> *windows = CFBridgingRelease(CGWindowListCopyWindowInfo(
        kCGWindowListOptionOnScreenOnly | kCGWindowListExcludeDesktopElements, kCGNullWindowID));
    for (NSDictionary *window in windows) {
        if ([window[(__bridge NSString *)kCGWindowOwnerPID] intValue] != pid ||
            [window[(__bridge NSString *)kCGWindowLayer] intValue] != 0) continue;
        CGRect bounds;
        if (!CGRectMakeWithDictionaryRepresentation(
                (__bridge CFDictionaryRef)window[(__bridge NSString *)kCGWindowBounds], &bounds) ||
            bounds.size.width < 120 || bounds.size.height < 80) continue;
        return [window[(__bridge NSString *)kCGWindowNumber] unsignedIntValue];
    }
    return kCGNullWindowID;
}

char *ariane_frontmost_source(void) {
    @autoreleasepool {
        NSRunningApplication *app = NSWorkspace.sharedWorkspace.frontmostApplication;
        if (!app || app.processIdentifier <= 0) return NULL;
        pid_t pid = app.processIdentifier;
        return json(@{
            @"pid": @(pid),
            @"application": app.localizedName ?: app.bundleIdentifier ?: @"",
            @"bundleId": app.bundleIdentifier ?: @"",
            @"windowId": @(pid == getpid() ? kCGNullWindowID : frontWindow(pid)),
        });
    }
}

static id attribute(AXUIElementRef element, CFStringRef key) {
    CFTypeRef value = NULL;
    if (AXUIElementCopyAttributeValue(element, key, &value) != kAXErrorSuccess) return nil;
    return CFBridgingRelease(value);
}

static NSString *address(id value) {
    if ([value isKindOfClass:NSURL.class]) return [value absoluteString];
    if (![value isKindOfClass:NSString.class]) return nil;
    if ([value hasPrefix:@"/"]) return [NSURL fileURLWithPath:value].absoluteString;
    return value;
}

static BOOL reopenable(NSString *value) {
    if (value.length > 8192) return NO;
    NSURL *url = [NSURL URLWithString:value ?: @""];
    if (url.fileURL)
        return (url.host.length == 0 || [url.host isEqualToString:@"localhost"]) &&
            [NSFileManager.defaultManager fileExistsAtPath:url.path];
    NSString *scheme = url.scheme.lowercaseString;
    return url.host.length &&
        ([scheme isEqualToString:@"http"] || [scheme isEqualToString:@"https"]);
}

static BOOL browser(NSString *bundle) {
    NSString *identifier = bundle.lowercaseString;
    for (NSString *prefix in @[@"com.apple.safari", @"com.google.chrome", @"org.chromium.chromium",
        @"com.microsoft.edgemac", @"org.mozilla.firefox", @"com.brave.browser", @"com.operasoftware.opera",
        @"com.vivaldi.vivaldi", @"company.thebrowser",
        @"com.kagi.kagimacos", @"app.zen-browser.zen"]) {
        if ([identifier hasPrefix:prefix]) return YES;
    }
    return NO;
}

// Follow window chrome to the top-level web area, without visiting page frames or links.
static NSString *webAddress(AXUIElementRef window) {
    NSMutableArray *queue = [NSMutableArray arrayWithObject:(__bridge id)window];
    NSString *toolbarAddress = nil;
    NSTimeInterval deadline = NSProcessInfo.processInfo.systemUptime + 0.18;
    for (NSUInteger i = 0; i < queue.count && i < 80; i++) {
        if (NSProcessInfo.processInfo.systemUptime >= deadline) break;
        AXUIElementRef node = (__bridge AXUIElementRef)queue[i];
        NSString *role = attribute(node, kAXRoleAttribute);
        if ([role isEqualToString:@"AXWebArea"]) {
            NSString *url = address(attribute(node, kAXURLAttribute));
            if (reopenable(url)) return url;
            continue;
        }
        if ([role isEqualToString:(__bridge NSString *)kAXTextFieldRole]) {
            NSString *identifier = attribute(node, kAXIdentifierAttribute);
            if ([identifier isEqualToString:@"Address and search bar"] ||
                [identifier isEqualToString:@"WEB_BROWSER_ADDRESS_AND_SEARCH_FIELD"] ||
                [identifier isEqualToString:@"urlbar-input"]) {
                if (![attribute(node, kAXFocusedAttribute) boolValue]) {
                    NSString *url = address(attribute(node, kAXValueAttribute));
                    if (reopenable(url)) toolbarAddress = url;
                }
            }
        }
        NSArray *children = attribute(node, kAXChildrenAttribute);
        for (id child in children) {
            if (queue.count >= 80) break;
            [queue addObject:child];
        }
    }
    return toolbarAddress;
}

static NSDictionary *document(pid_t pid, NSString *bundle) {
    NSMutableDictionary *result = [NSMutableDictionary dictionary];
    if (!AXIsProcessTrusted()) return result;
    AXUIElementRef app = AXUIElementCreateApplication(pid);
    if (!app) return result;
    AXUIElementSetMessagingTimeout(app, 0.06f);
    id focused = attribute(app, kAXFocusedWindowAttribute) ?: attribute(app, kAXMainWindowAttribute);
    if (focused && CFGetTypeID((__bridge CFTypeRef)focused) == AXUIElementGetTypeID()) {
        AXUIElementRef window = (__bridge AXUIElementRef)focused;
        NSString *url = address(attribute(window, kAXDocumentAttribute));
        if (!reopenable(url) && browser(bundle)) url = webAddress(window);
        if (reopenable(url)) result[@"url"] = url;
        id title = attribute(window, kAXTitleAttribute);
        if ([title isKindOfClass:NSString.class] && [title length]) result[@"title"] = title;
    }
    CFRelease(app);
    return result;
}

static NSString *encodedScreenshot(CGImageRef image) {
    NSMutableData *data = [NSMutableData data];
    CGImageDestinationRef encoder = CGImageDestinationCreateWithData(
        (__bridge CFMutableDataRef)data, CFSTR("public.jpeg"), 1, NULL);
    if (!encoder) return nil;
    CGImageDestinationAddImage(encoder, image, (__bridge CFDictionaryRef)@{
        (__bridge NSString *)kCGImageDestinationLossyCompressionQuality: @0.72,
    });
    BOOL encoded = CGImageDestinationFinalize(encoder);
    CFRelease(encoder);
    return encoded && data.length <= 384 * 1024 ? [data base64EncodedStringWithOptions:0] : nil;
}

static NSString *screenshot(CGWindowID windowId, pid_t pid) {
    if (windowId == kCGNullWindowID) return nil;
    dispatch_semaphore_t done = dispatch_semaphore_create(0);
    __block NSString *output = nil;
    [SCShareableContent getShareableContentExcludingDesktopWindows:YES onScreenWindowsOnly:NO
        completionHandler:^(SCShareableContent *content, NSError *error) {
            SCWindow *target = nil;
            for (SCWindow *window in content.windows) {
                if (window.windowID == windowId && window.owningApplication.processID == pid) {
                    target = window;
                    break;
                }
            }
            if (!target || error) {
                dispatch_semaphore_signal(done);
                return;
            }
            CGRect frame = target.frame;
            CGFloat longest = MAX(frame.size.width, frame.size.height);
            if (longest <= 0) {
                dispatch_semaphore_signal(done);
                return;
            }
            CGFloat scale = MIN(1, 1280 / longest);
            SCStreamConfiguration *configuration = [SCStreamConfiguration new];
            configuration.width = MAX(1, (size_t)round(frame.size.width * scale));
            configuration.height = MAX(1, (size_t)round(frame.size.height * scale));
            configuration.showsCursor = NO;
            configuration.ignoreShadowsSingleWindow = YES;
            SCContentFilter *filter = [[SCContentFilter alloc] initWithDesktopIndependentWindow:target];
            [SCScreenshotManager captureImageWithFilter:filter configuration:configuration
                completionHandler:^(CGImageRef image, NSError *failure) {
                    if (image && !failure) output = encodedScreenshot(image);
                    dispatch_semaphore_signal(done);
                }];
        }];
    return dispatch_semaphore_wait(done, dispatch_time(DISPATCH_TIME_NOW, 1100 * NSEC_PER_MSEC)) == 0
        ? output : nil;
}

char *ariane_read_capture_source(pid_t pid, const char *bundle, CGWindowID windowId) {
    @autoreleasepool {
        NSString *identifier = [NSString stringWithUTF8String:bundle];
        NSMutableDictionary *value = [document(pid, identifier) mutableCopy];
        if (!value[@"url"]) {
            NSString *image = screenshot(windowId, pid);
            if (image) value[@"screenshot"] = image;
        }
        return json(value);
    }
}
