//! One step of the lattice Boltzmann method, four cubes at a time (WebAssembly's 128-bit vectors): the same sums as
//! src/analysis/latticeStep.ts for the cubes with nothing but air round them. Our own. Build: wasm/lattice/build.sh,
//! which writes src/analysis/latticeWasm.ts. The arrays live in this module's memory, past what it starts with.
#![no_std]
use core::arch::wasm32::*;

#[panic_handler]
fn panic(_: &core::panic::PanicInfo) -> ! {
    unreachable()
}

/// `n`: how far apart the 19 directions lie. `yb`, `yf`, `zb`, `zf`: the way to the cube one back and one on along y and
/// z (at the edge of a box wrapped round: to its far side). `runs`: pairs (first cube, how many in a row along x). What is left of a run past its fours is not done (the caller
/// lists runs of whole fours). `mix`: the eddies' size squared per cube, or null for `cs2` all over.
#[allow(clippy::too_many_arguments)]
#[unsafe(no_mangle)]
pub unsafe extern "C" fn step(f: *const f32, g: *mut f32, n: usize, yb: i32, yf: i32, zb: i32, zf: i32, runs: *const u32, count: usize, tau0: f32, cs2: f32, mix: *const f32, regular: i32) {
    unsafe {
        let (yb, yf, zb, zf) = (yb as isize, yf as isize, zb as isize, zf as isize);
        let n = n as isize;
        let one = f32x4_splat(1.0);
        let half = f32x4_splat(0.5);
        let three = f32x4_splat(3.0);
        let two = f32x4_splat(2.0);
        let hi = f32x4_splat(2.0 / 3.0);
        let lo = f32x4_splat(-1.0 / 3.0);
        let (w0, w1, w2) = (f32x4_splat(1.0 / 3.0), f32x4_splat(1.0 / 18.0), f32x4_splat(1.0 / 36.0));
        let (k0, k1, k2) = (f32x4_splat(1.5), f32x4_splat(0.25), f32x4_splat(0.125));
        let t0 = f32x4_splat(tau0);
        let t2 = f32x4_splat(tau0 * tau0);
        let ks = f32x4_splat(18.0 * core::f32::consts::SQRT_2);
        for r in 0..count {
            let first = *runs.add(2 * r) as isize;
            let len = *runs.add(2 * r + 1) as isize;
            let mut i = first;
            while i < first + len {
                let p0 = v128_load(f.offset(i) as *const v128);
                let p1 = v128_load(f.offset(1 * n + i - 1) as *const v128);
                let p2 = v128_load(f.offset(2 * n + i + 1) as *const v128);
                let p3 = v128_load(f.offset(3 * n + i + yb) as *const v128);
                let p4 = v128_load(f.offset(4 * n + i + yf) as *const v128);
                let p5 = v128_load(f.offset(5 * n + i + zb) as *const v128);
                let p6 = v128_load(f.offset(6 * n + i + zf) as *const v128);
                let p7 = v128_load(f.offset(7 * n + i - 1 + yb) as *const v128);
                let p8 = v128_load(f.offset(8 * n + i + 1 + yf) as *const v128);
                let p9 = v128_load(f.offset(9 * n + i - 1 + yf) as *const v128);
                let p10 = v128_load(f.offset(10 * n + i + 1 + yb) as *const v128);
                let p11 = v128_load(f.offset(11 * n + i - 1 + zb) as *const v128);
                let p12 = v128_load(f.offset(12 * n + i + 1 + zf) as *const v128);
                let p13 = v128_load(f.offset(13 * n + i - 1 + zf) as *const v128);
                let p14 = v128_load(f.offset(14 * n + i + 1 + zb) as *const v128);
                let p15 = v128_load(f.offset(15 * n + i + yb + zb) as *const v128);
                let p16 = v128_load(f.offset(16 * n + i + yf + zf) as *const v128);
                let p17 = v128_load(f.offset(17 * n + i + yb + zf) as *const v128);
                let p18 = v128_load(f.offset(18 * n + i + yf + zb) as *const v128);
                let rho = f32x4_add(f32x4_add(f32x4_add(f32x4_add(f32x4_add(f32x4_add(f32x4_add(f32x4_add(f32x4_add(f32x4_add(f32x4_add(f32x4_add(f32x4_add(f32x4_add(f32x4_add(f32x4_add(f32x4_add(f32x4_add(p0, p1), p2), p3), p4), p5), p6), p7), p8), p9), p10), p11), p12), p13), p14), p15), p16), p17), p18);
                let inv = f32x4_div(one, rho);
                let ux = f32x4_mul(f32x4_sub(f32x4_sub(f32x4_sub(f32x4_sub(f32x4_sub(f32x4_add(f32x4_add(f32x4_add(f32x4_add(p1, p7), p9), p11), p13), p2), p8), p10), p12), p14), inv);
                let uy = f32x4_mul(f32x4_sub(f32x4_sub(f32x4_sub(f32x4_sub(f32x4_sub(f32x4_add(f32x4_add(f32x4_add(f32x4_add(p3, p7), p10), p15), p17), p4), p8), p9), p16), p18), inv);
                let uz = f32x4_mul(f32x4_sub(f32x4_sub(f32x4_sub(f32x4_sub(f32x4_sub(f32x4_add(f32x4_add(f32x4_add(f32x4_add(p5, p11), p14), p15), p18), p6), p12), p13), p16), p17), inv);
                let u2 = f32x4_mul(k0, f32x4_add(f32x4_add(f32x4_mul(ux, ux), f32x4_mul(uy, uy)), f32x4_mul(uz, uz)));
                let base = f32x4_sub(one, u2);
                let (r0, r1, r2) = (f32x4_mul(w0, rho), f32x4_mul(w1, rho), f32x4_mul(w2, rho));
                let e0 = f32x4_mul(r0, base);
                let c = f32x4_mul(three, ux);
                let s = f32x4_add(base, f32x4_mul(half, f32x4_mul(c, c)));
                let e1 = f32x4_mul(r1, f32x4_add(s, c));
                let e2 = f32x4_mul(r1, f32x4_sub(s, c));
                let c = f32x4_mul(three, uy);
                let s = f32x4_add(base, f32x4_mul(half, f32x4_mul(c, c)));
                let e3 = f32x4_mul(r1, f32x4_add(s, c));
                let e4 = f32x4_mul(r1, f32x4_sub(s, c));
                let c = f32x4_mul(three, uz);
                let s = f32x4_add(base, f32x4_mul(half, f32x4_mul(c, c)));
                let e5 = f32x4_mul(r1, f32x4_add(s, c));
                let e6 = f32x4_mul(r1, f32x4_sub(s, c));
                let c = f32x4_mul(three, f32x4_add(ux, uy));
                let s = f32x4_add(base, f32x4_mul(half, f32x4_mul(c, c)));
                let e7 = f32x4_mul(r2, f32x4_add(s, c));
                let e8 = f32x4_mul(r2, f32x4_sub(s, c));
                let c = f32x4_mul(three, f32x4_sub(ux, uy));
                let s = f32x4_add(base, f32x4_mul(half, f32x4_mul(c, c)));
                let e9 = f32x4_mul(r2, f32x4_add(s, c));
                let e10 = f32x4_mul(r2, f32x4_sub(s, c));
                let c = f32x4_mul(three, f32x4_add(ux, uz));
                let s = f32x4_add(base, f32x4_mul(half, f32x4_mul(c, c)));
                let e11 = f32x4_mul(r2, f32x4_add(s, c));
                let e12 = f32x4_mul(r2, f32x4_sub(s, c));
                let c = f32x4_mul(three, f32x4_sub(ux, uz));
                let s = f32x4_add(base, f32x4_mul(half, f32x4_mul(c, c)));
                let e13 = f32x4_mul(r2, f32x4_add(s, c));
                let e14 = f32x4_mul(r2, f32x4_sub(s, c));
                let c = f32x4_mul(three, f32x4_add(uy, uz));
                let s = f32x4_add(base, f32x4_mul(half, f32x4_mul(c, c)));
                let e15 = f32x4_mul(r2, f32x4_add(s, c));
                let e16 = f32x4_mul(r2, f32x4_sub(s, c));
                let c = f32x4_mul(three, f32x4_sub(uy, uz));
                let s = f32x4_add(base, f32x4_mul(half, f32x4_mul(c, c)));
                let e17 = f32x4_mul(r2, f32x4_add(s, c));
                let e18 = f32x4_mul(r2, f32x4_sub(s, c));
                let n1 = f32x4_sub(p1, e1);
                let n2 = f32x4_sub(p2, e2);
                let n3 = f32x4_sub(p3, e3);
                let n4 = f32x4_sub(p4, e4);
                let n5 = f32x4_sub(p5, e5);
                let n6 = f32x4_sub(p6, e6);
                let n7 = f32x4_sub(p7, e7);
                let n8 = f32x4_sub(p8, e8);
                let n9 = f32x4_sub(p9, e9);
                let n10 = f32x4_sub(p10, e10);
                let n11 = f32x4_sub(p11, e11);
                let n12 = f32x4_sub(p12, e12);
                let n13 = f32x4_sub(p13, e13);
                let n14 = f32x4_sub(p14, e14);
                let n15 = f32x4_sub(p15, e15);
                let n16 = f32x4_sub(p16, e16);
                let n17 = f32x4_sub(p17, e17);
                let n18 = f32x4_sub(p18, e18);
                let pxx = f32x4_add(f32x4_add(f32x4_add(f32x4_add(f32x4_add(f32x4_add(f32x4_add(f32x4_add(f32x4_add(n1, n2), n7), n8), n9), n10), n11), n12), n13), n14);
                let pyy = f32x4_add(f32x4_add(f32x4_add(f32x4_add(f32x4_add(f32x4_add(f32x4_add(f32x4_add(f32x4_add(n3, n4), n7), n8), n9), n10), n15), n16), n17), n18);
                let pzz = f32x4_add(f32x4_add(f32x4_add(f32x4_add(f32x4_add(f32x4_add(f32x4_add(f32x4_add(f32x4_add(n5, n6), n11), n12), n13), n14), n15), n16), n17), n18);
                let pxy = f32x4_sub(f32x4_sub(f32x4_add(n7, n8), n9), n10);
                let pxz = f32x4_sub(f32x4_sub(f32x4_add(n11, n12), n13), n14);
                let pyz = f32x4_sub(f32x4_sub(f32x4_add(n15, n16), n17), n18);
                let sh = f32x4_add(f32x4_add(f32x4_mul(pxy, pxy), f32x4_mul(pxz, pxz)), f32x4_mul(pyz, pyz));
                let qq = f32x4_sqrt(f32x4_add(f32x4_add(f32x4_add(f32x4_mul(pxx, pxx), f32x4_mul(pyy, pyy)), f32x4_mul(pzz, pzz)), f32x4_mul(two, sh)));
                let m = if mix.is_null() { f32x4_splat(cs2) } else { v128_load(mix.offset(i) as *const v128) };
                let tau = f32x4_mul(half, f32x4_add(t0, f32x4_sqrt(f32x4_add(t2, f32x4_mul(f32x4_mul(f32x4_mul(ks, m), qq), inv)))));
                let om = f32x4_div(one, tau);
                if regular != 0 {
                    let a = f32x4_sub(one, om);
                    let (hxx, lxx) = (f32x4_mul(hi, pxx), f32x4_mul(lo, pxx));
                    let (hyy, lyy) = (f32x4_mul(hi, pyy), f32x4_mul(lo, pyy));
                    let (hzz, lzz) = (f32x4_mul(hi, pzz), f32x4_mul(lo, pzz));
                    v128_store(g.offset(i) as *mut v128, f32x4_add(e0, f32x4_mul(a, f32x4_mul(k0, f32x4_add(f32x4_add(lxx, lyy), lzz)))));
                    v128_store(g.offset(1 * n + i) as *mut v128, f32x4_add(e1, f32x4_mul(a, f32x4_mul(k1, f32x4_add(f32x4_add(hxx, lyy), lzz)))));
                    v128_store(g.offset(2 * n + i) as *mut v128, f32x4_add(e2, f32x4_mul(a, f32x4_mul(k1, f32x4_add(f32x4_add(hxx, lyy), lzz)))));
                    v128_store(g.offset(3 * n + i) as *mut v128, f32x4_add(e3, f32x4_mul(a, f32x4_mul(k1, f32x4_add(f32x4_add(lxx, hyy), lzz)))));
                    v128_store(g.offset(4 * n + i) as *mut v128, f32x4_add(e4, f32x4_mul(a, f32x4_mul(k1, f32x4_add(f32x4_add(lxx, hyy), lzz)))));
                    v128_store(g.offset(5 * n + i) as *mut v128, f32x4_add(e5, f32x4_mul(a, f32x4_mul(k1, f32x4_add(f32x4_add(lxx, lyy), hzz)))));
                    v128_store(g.offset(6 * n + i) as *mut v128, f32x4_add(e6, f32x4_mul(a, f32x4_mul(k1, f32x4_add(f32x4_add(lxx, lyy), hzz)))));
                    v128_store(g.offset(7 * n + i) as *mut v128, f32x4_add(e7, f32x4_mul(a, f32x4_mul(k2, f32x4_add(f32x4_add(f32x4_add(hxx, hyy), lzz), f32x4_mul(two, pxy))))));
                    v128_store(g.offset(8 * n + i) as *mut v128, f32x4_add(e8, f32x4_mul(a, f32x4_mul(k2, f32x4_add(f32x4_add(f32x4_add(hxx, hyy), lzz), f32x4_mul(two, pxy))))));
                    v128_store(g.offset(9 * n + i) as *mut v128, f32x4_add(e9, f32x4_mul(a, f32x4_mul(k2, f32x4_sub(f32x4_add(f32x4_add(hxx, hyy), lzz), f32x4_mul(two, pxy))))));
                    v128_store(g.offset(10 * n + i) as *mut v128, f32x4_add(e10, f32x4_mul(a, f32x4_mul(k2, f32x4_sub(f32x4_add(f32x4_add(hxx, hyy), lzz), f32x4_mul(two, pxy))))));
                    v128_store(g.offset(11 * n + i) as *mut v128, f32x4_add(e11, f32x4_mul(a, f32x4_mul(k2, f32x4_add(f32x4_add(f32x4_add(hxx, lyy), hzz), f32x4_mul(two, pxz))))));
                    v128_store(g.offset(12 * n + i) as *mut v128, f32x4_add(e12, f32x4_mul(a, f32x4_mul(k2, f32x4_add(f32x4_add(f32x4_add(hxx, lyy), hzz), f32x4_mul(two, pxz))))));
                    v128_store(g.offset(13 * n + i) as *mut v128, f32x4_add(e13, f32x4_mul(a, f32x4_mul(k2, f32x4_sub(f32x4_add(f32x4_add(hxx, lyy), hzz), f32x4_mul(two, pxz))))));
                    v128_store(g.offset(14 * n + i) as *mut v128, f32x4_add(e14, f32x4_mul(a, f32x4_mul(k2, f32x4_sub(f32x4_add(f32x4_add(hxx, lyy), hzz), f32x4_mul(two, pxz))))));
                    v128_store(g.offset(15 * n + i) as *mut v128, f32x4_add(e15, f32x4_mul(a, f32x4_mul(k2, f32x4_add(f32x4_add(f32x4_add(lxx, hyy), hzz), f32x4_mul(two, pyz))))));
                    v128_store(g.offset(16 * n + i) as *mut v128, f32x4_add(e16, f32x4_mul(a, f32x4_mul(k2, f32x4_add(f32x4_add(f32x4_add(lxx, hyy), hzz), f32x4_mul(two, pyz))))));
                    v128_store(g.offset(17 * n + i) as *mut v128, f32x4_add(e17, f32x4_mul(a, f32x4_mul(k2, f32x4_sub(f32x4_add(f32x4_add(lxx, hyy), hzz), f32x4_mul(two, pyz))))));
                    v128_store(g.offset(18 * n + i) as *mut v128, f32x4_add(e18, f32x4_mul(a, f32x4_mul(k2, f32x4_sub(f32x4_add(f32x4_add(lxx, hyy), hzz), f32x4_mul(two, pyz))))));
                } else {
                    v128_store(g.offset(i) as *mut v128, f32x4_sub(p0, f32x4_mul(om, f32x4_sub(p0, e0))));
                    v128_store(g.offset(1 * n + i) as *mut v128, f32x4_sub(p1, f32x4_mul(om, f32x4_sub(p1, e1))));
                    v128_store(g.offset(2 * n + i) as *mut v128, f32x4_sub(p2, f32x4_mul(om, f32x4_sub(p2, e2))));
                    v128_store(g.offset(3 * n + i) as *mut v128, f32x4_sub(p3, f32x4_mul(om, f32x4_sub(p3, e3))));
                    v128_store(g.offset(4 * n + i) as *mut v128, f32x4_sub(p4, f32x4_mul(om, f32x4_sub(p4, e4))));
                    v128_store(g.offset(5 * n + i) as *mut v128, f32x4_sub(p5, f32x4_mul(om, f32x4_sub(p5, e5))));
                    v128_store(g.offset(6 * n + i) as *mut v128, f32x4_sub(p6, f32x4_mul(om, f32x4_sub(p6, e6))));
                    v128_store(g.offset(7 * n + i) as *mut v128, f32x4_sub(p7, f32x4_mul(om, f32x4_sub(p7, e7))));
                    v128_store(g.offset(8 * n + i) as *mut v128, f32x4_sub(p8, f32x4_mul(om, f32x4_sub(p8, e8))));
                    v128_store(g.offset(9 * n + i) as *mut v128, f32x4_sub(p9, f32x4_mul(om, f32x4_sub(p9, e9))));
                    v128_store(g.offset(10 * n + i) as *mut v128, f32x4_sub(p10, f32x4_mul(om, f32x4_sub(p10, e10))));
                    v128_store(g.offset(11 * n + i) as *mut v128, f32x4_sub(p11, f32x4_mul(om, f32x4_sub(p11, e11))));
                    v128_store(g.offset(12 * n + i) as *mut v128, f32x4_sub(p12, f32x4_mul(om, f32x4_sub(p12, e12))));
                    v128_store(g.offset(13 * n + i) as *mut v128, f32x4_sub(p13, f32x4_mul(om, f32x4_sub(p13, e13))));
                    v128_store(g.offset(14 * n + i) as *mut v128, f32x4_sub(p14, f32x4_mul(om, f32x4_sub(p14, e14))));
                    v128_store(g.offset(15 * n + i) as *mut v128, f32x4_sub(p15, f32x4_mul(om, f32x4_sub(p15, e15))));
                    v128_store(g.offset(16 * n + i) as *mut v128, f32x4_sub(p16, f32x4_mul(om, f32x4_sub(p16, e16))));
                    v128_store(g.offset(17 * n + i) as *mut v128, f32x4_sub(p17, f32x4_mul(om, f32x4_sub(p17, e17))));
                    v128_store(g.offset(18 * n + i) as *mut v128, f32x4_sub(p18, f32x4_mul(om, f32x4_sub(p18, e18))));
                }
                i += 4;
            }
        }
    }
}
