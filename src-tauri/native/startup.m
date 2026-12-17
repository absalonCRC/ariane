#import <AppKit/AppKit.h>
#include <stdbool.h>

// Called only on the main thread, before Tauri opens any windows.
bool ariane_activate_existing_copy(void) {
    @autoreleasepool {
        NSString *identifier = NSBundle.mainBundle.bundleIdentifier;
        if (!identifier.length) return false;
        NSRunningApplication *current = NSRunningApplication.currentApplication;
        NSRunningApplication *other = nil;
        for (NSRunningApplication *app in
             [NSRunningApplication runningApplicationsWithBundleIdentifier:identifier]) {
            if (app.processIdentifier == current.processIdentifier || app.terminated) continue;
            if (other) return false;
            other = app;
        }
        if (!other.finishedLaunching) return false;
        if (@available(macOS 14.0, *)) [NSApp yieldActivationToApplication:other];
        return [other activateWithOptions:NSApplicationActivateAllWindows];
    }
}

const char *ariane_startup_language(void) {
    @autoreleasepool {
        NSString *language = NSBundle.mainBundle.preferredLocalizations.firstObject;
        if ([language hasPrefix:@"es"]) return "es";
        if ([language hasPrefix:@"en"]) return "en";
        return "fr";
    }
}

void ariane_startup_alert(const char *title, const char *detail) {
    @autoreleasepool {
        // This process will exit after the alert. Complete the AppKit launch so
        // the alert accepts keyboard and accessibility input. Tao has no event
        // callback yet and must never create a workspace for the failed profile.
        NSApp.delegate = nil;
        [NSApp finishLaunching];
        if (@available(macOS 14.0, *)) [NSApp activate];
        NSAlert *alert = [[NSAlert alloc] init];
        alert.messageText = [NSString stringWithUTF8String:title];
        alert.informativeText = [NSString stringWithUTF8String:detail];
        [alert runModal];
    }
}
