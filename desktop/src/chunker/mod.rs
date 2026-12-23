#[cfg(not(any(target_os = "android", target_os = "ios")))]
mod algorithm;

#[cfg(any(target_os = "android", target_os = "ios"))]
mod mobile;
#[cfg(any(target_os = "android", target_os = "ios"))]
pub use mobile::{ChunkerError, ChunkerService};

#[cfg(not(any(target_os = "android", target_os = "ios")))]
mod native;
#[cfg(not(any(target_os = "android", target_os = "ios")))]
pub use native::{ChunkerError, ChunkerService};
