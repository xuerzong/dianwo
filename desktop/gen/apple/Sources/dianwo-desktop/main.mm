#include "bindings/bindings.h"

#import <AVFoundation/AVFoundation.h>
#import <UIKit/UIKit.h>
#import <WebKit/WebKit.h>
#import <math.h>
#import <objc/runtime.h>

@interface WKWebView (DianwoSafeArea)
@end

@implementation WKWebView (DianwoSafeArea)

+ (void)load {
	static dispatch_once_t onceToken;
	dispatch_once(&onceToken, ^{
		Method original = class_getInstanceMethod(self, @selector(initWithFrame:configuration:));
		Method swizzled = class_getInstanceMethod(self, @selector(initWithDianwoFrame:configuration:));
		if (original && swizzled) {
			method_exchangeImplementations(original, swizzled);
		}
	});
}

- (instancetype)initWithDianwoFrame:(CGRect)frame
					  configuration:(WKWebViewConfiguration *)configuration {
	self = [self initWithDianwoFrame:frame configuration:configuration];
	if (self) {
		self.scrollView.contentInsetAdjustmentBehavior = UIScrollViewContentInsetAdjustmentNever;
		self.scrollView.automaticallyAdjustsScrollIndicatorInsets = NO;
		self.scrollView.contentInset = UIEdgeInsetsZero;
		self.scrollView.scrollIndicatorInsets = UIEdgeInsetsZero;
	}
	return self;
}

@end

static WKWebView *findWebView(UIView *view) {
	if ([view isKindOfClass:[WKWebView class]]) {
		return (WKWebView *)view;
	}
	for (UIView *subview in view.subviews) {
		WKWebView *found = findWebView(subview);
		if (found) {
			return found;
		}
	}
	return nil;
}

static UIWindow *activeWindow(void) {
	for (UIScene *scene in UIApplication.sharedApplication.connectedScenes) {
		if (![scene isKindOfClass:[UIWindowScene class]]) {
			continue;
		}
		UIWindowScene *windowScene = (UIWindowScene *)scene;
		if (windowScene.activationState != UISceneActivationStateForegroundActive &&
			windowScene.activationState != UISceneActivationStateForegroundInactive) {
			continue;
		}
		for (UIWindow *window in windowScene.windows) {
			if (window.isKeyWindow) {
				return window;
			}
		}
		if (windowScene.windows.count > 0) {
			return windowScene.windows.firstObject;
		}
	}
	return UIApplication.sharedApplication.windows.firstObject;
}

static BOOL gKeyboardVisible = NO;

static void fill_webview_height(UIWindow *window) {
	if (!window) {
		return;
	}
	UIView *rootView = window.rootViewController.view;
	if (!rootView) {
		return;
	}
	CGRect windowBounds = window.bounds;
	if (!CGRectEqualToRect(rootView.frame, windowBounds)) {
		rootView.frame = windowBounds;
	}
	WKWebView *webView = findWebView(rootView);
	if (!webView || !webView.superview) {
		return;
	}
	webView.scrollView.contentInsetAdjustmentBehavior = UIScrollViewContentInsetAdjustmentNever;
	webView.scrollView.automaticallyAdjustsScrollIndicatorInsets = NO;
	webView.scrollView.contentInset = UIEdgeInsetsZero;
	webView.scrollView.scrollIndicatorInsets = UIEdgeInsetsZero;
	CGRect frame = webView.frame;
	frame.origin = CGPointZero;
	frame.size.width = CGRectGetWidth(windowBounds);
	frame.size.height = CGRectGetHeight(windowBounds);
	if (CGRectEqualToRect(webView.frame, frame)) {
		return;
	}
	webView.frame = frame;
}

static void configure_keyboard_avoidance(void) {
	[[NSNotificationCenter defaultCenter]
		addObserverForName:UIKeyboardWillChangeFrameNotification
					object:nil
					 queue:[NSOperationQueue mainQueue]
				usingBlock:^(NSNotification *notification) {
		UIWindow *window = activeWindow();
		if (!window) {
			return;
		}
		WKWebView *webView = findWebView(window.rootViewController.view);
		if (!webView || !webView.superview) {
			return;
		}
		NSDictionary *info = notification.userInfo;
		CGRect endFrame = [info[UIKeyboardFrameEndUserInfoKey] CGRectValue];
		CGRect keyboardInWindow = [window convertRect:endFrame fromWindow:nil];
		CGRect keyboardInSuperview = [webView.superview convertRect:keyboardInWindow fromView:window];
		CGRect frame = webView.frame;
		BOOL keyboardVisible =
			CGRectGetMinY(keyboardInWindow) < CGRectGetHeight(window.bounds) - 0.5 &&
			CGRectGetHeight(endFrame) > 0.5;
		gKeyboardVisible = keyboardVisible;
		CGFloat nextHeight;
		if (keyboardVisible) {
			nextHeight = CGRectGetMinY(keyboardInSuperview) - CGRectGetMinY(frame);
		} else {
			nextHeight = CGRectGetHeight(webView.superview.bounds) - CGRectGetMinY(frame);
		}
		if (nextHeight <= 1) {
			nextHeight = 1;
		}
		CGFloat maxHeight = CGRectGetHeight(webView.superview.bounds) - CGRectGetMinY(frame);
		if (maxHeight > 1 && nextHeight > maxHeight) {
			nextHeight = maxHeight;
		}
		if (fabs(frame.size.height - nextHeight) < 1) {
			return;
		}
		frame.size.height = nextHeight;
		NSTimeInterval duration = [info[UIKeyboardAnimationDurationUserInfoKey] doubleValue];
		UIViewAnimationCurve curve =
			(UIViewAnimationCurve)[info[UIKeyboardAnimationCurveUserInfoKey] integerValue];
		UIViewAnimationOptions options =
			UIViewAnimationOptionBeginFromCurrentState | (UIViewAnimationOptions)(curve << 16);
		[UIView animateWithDuration:duration
							  delay:0
							options:options
						 animations:^{
			webView.frame = frame;
		}
						 completion:nil];
	}];

	[[NSNotificationCenter defaultCenter]
		addObserverForName:UIApplicationDidBecomeActiveNotification
					object:nil
					 queue:[NSOperationQueue mainQueue]
				usingBlock:^(NSNotification *notification) {
		dispatch_after(dispatch_time(DISPATCH_TIME_NOW, (int64_t)(0.35 * NSEC_PER_SEC)),
			dispatch_get_main_queue(), ^{
				if (!gKeyboardVisible) {
					fill_webview_height(activeWindow());
				}
			});
	}];

	[[NSNotificationCenter defaultCenter]
		addObserverForName:UIWindowDidBecomeVisibleNotification
					object:nil
					 queue:[NSOperationQueue mainQueue]
				usingBlock:^(NSNotification *notification) {
		UIWindow *window = notification.object;
		if (![window isKindOfClass:[UIWindow class]]) {
			return;
		}
		dispatch_after(dispatch_time(DISPATCH_TIME_NOW, (int64_t)(0.1 * NSEC_PER_SEC)),
			dispatch_get_main_queue(), ^{
				if (!gKeyboardVisible) {
					fill_webview_height(window);
				}
			});
	}];
}

extern "C" void dianwo_configure_audio_session(void) {
	@autoreleasepool {
		NSError *categoryError = nil;
		BOOL categorySet = [[AVAudioSession sharedInstance]
			setCategory:AVAudioSessionCategoryPlayback
			error:&categoryError];
		NSError *activeError = nil;
		BOOL activeSet = [[AVAudioSession sharedInstance] setActive:YES error:&activeError];
		NSLog(@"[dianwo] audio session category=%d active=%d categoryError=%@ activeError=%@",
			categorySet, activeSet, categoryError, activeError);
	}
}

int main(int argc, char * argv[]) {
	dianwo_configure_audio_session();
	configure_keyboard_avoidance();
	ffi::start_app();
	return 0;
}
