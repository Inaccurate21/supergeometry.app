// SPDX-License-Identifier: MIT
//! (superGeometry) The clock the reader times its steps by: `std::time::Instant`, except in WebAssembly without a
//! host, which has no clock (`Instant::now` panics there): a clock that stands still (every step takes no time).
#[cfg(not(target_arch = "wasm32"))]
pub use std::time::Instant;

#[cfg(target_arch = "wasm32")]
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord)]
pub struct Instant;

#[cfg(target_arch = "wasm32")]
impl Instant {
    pub fn now() -> Instant { Instant }
    pub fn elapsed(&self) -> std::time::Duration { std::time::Duration::ZERO }
    pub fn duration_since(&self, _: Instant) -> std::time::Duration { std::time::Duration::ZERO }
    pub fn saturating_duration_since(&self, _: Instant) -> std::time::Duration { std::time::Duration::ZERO }
}
