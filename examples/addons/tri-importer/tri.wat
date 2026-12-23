;; An example importer for add-on packs (see src/io/wasmImport.ts): reads ".tri" files - triangles as plain 32-bit
;; floats, nine a triangle (three corners x, y, z), little-endian - and gives back a binary STL.
;; Build: npx wat2wasm tri.wat -o tri.wasm   (or let tests/work18.test.ts build it)
(module
  (memory (export "memory") 2)
  ;; The next free byte (a bump allocator: nothing is freed - one file a run).
  (global $top (mut i32) (i32.const 1024))

  (func $alloc (export "alloc") (param $n i32) (result i32)
    (local $p i32) (local $need i32) (local $have i32)
    (local.set $p (global.get $top))
    (local.set $need (i32.add (local.get $p) (local.get $n)))
    (local.set $have (i32.mul (memory.size) (i32.const 65536)))
    (if (i32.gt_u (local.get $need) (local.get $have))
      (then
        (if (i32.lt_s
              (memory.grow (i32.add (i32.div_u (i32.sub (local.get $need) (local.get $have)) (i32.const 65536)) (i32.const 1)))
              (i32.const 0))
          (then (return (i32.const 0))))))
    ;; (Kept 8-aligned.)
    (global.set $top (i32.and (i32.add (local.get $need) (i32.const 7)) (i32.const -8)))
    (local.get $p))

  (func (export "convert") (param $ptr i32) (param $len i32) (result i32)
    (local $count i32) (local $size i32) (local $out i32) (local $i i32) (local $dst i32)
    ;; Not whole triangles: can't be read.
    (if (i32.or (i32.eqz (local.get $len)) (i32.rem_u (local.get $len) (i32.const 36)))
      (then (return (i32.const 0))))
    (local.set $count (i32.div_u (local.get $len) (i32.const 36)))
    (local.set $size (i32.add (i32.const 84) (i32.mul (local.get $count) (i32.const 50))))
    (local.set $out (call $alloc (i32.add (local.get $size) (i32.const 4))))
    (if (i32.eqz (local.get $out)) (then (return (i32.const 0))))
    ;; The answer's length, then the STL: 80 bytes of header (left zero), the count, each triangle 50 bytes.
    (i32.store (local.get $out) (local.get $size))
    (i32.store (i32.add (local.get $out) (i32.const 84)) (local.get $count))
    (block $end
      (loop $next
        (br_if $end (i32.ge_u (local.get $i) (local.get $count)))
        (local.set $dst (i32.add (i32.add (local.get $out) (i32.const 88)) (i32.mul (local.get $i) (i32.const 50))))
        ;; (The normal left zero: readers work it out from the corners.)
        (memory.copy
          (i32.add (local.get $dst) (i32.const 12))
          (i32.add (local.get $ptr) (i32.mul (local.get $i) (i32.const 36)))
          (i32.const 36))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $next)))
    (local.get $out)))
