#include "bindings/bindings.h"

#import <AVFoundation/AVFoundation.h>
#import <UIKit/UIKit.h>
#import <WebKit/WebKit.h>
#import <math.h>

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
		CGFloat nextHeight = CGRectGetMinY(keyboardInSuperview) - CGRectGetMinY(frame);
		if (nextHeight <= 1) {
			nextHeight = 1;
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
