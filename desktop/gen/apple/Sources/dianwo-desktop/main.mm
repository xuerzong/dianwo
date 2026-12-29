#include "bindings/bindings.h"

#import <AVFoundation/AVFoundation.h>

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
	ffi::start_app();
	return 0;
}
