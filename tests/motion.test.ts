// Motion: values between key poses, the order of keys, how long it runs, the first contact found.
import { duration, firstContact, nextAt, sorted, valuesAt, type MotionKey } from "../src/assembly/motion";
import { check, done } from "./kit";

const keys: MotionKey[] = [
  { at: 2, values: { h: 90, "c:2": 10 } },
  { at: 0, values: {} },
  { at: 5, values: { h: 0 } },
];
check("keys in time order", sorted(keys).map((k) => k.at).join() === "0,2,5");
check("duration: the last key", duration(keys) === 5);
check("half way to the first key: half its values", valuesAt(keys, 1).h === 45 && valuesAt(keys, 1)["c:2"] === 5, valuesAt(keys, 1));
check("between keys 2 and 5", Math.abs(valuesAt(keys, 3.5).h - 45) < 1e-9 && Math.abs(valuesAt(keys, 3.5)["c:2"] - 5) < 1e-9, valuesAt(keys, 3.5));
check("before the start and after the end: held", valuesAt(keys, -1).h === undefined && valuesAt(keys, 9).h === 0);
check("no keys: nothing moves", JSON.stringify(valuesAt([], 1)) === "{}" && duration([]) === 0);
check("the next key goes 2 s after the last", nextAt(keys) === 7 && nextAt([]) === 0);
check("two keys at one moment: the later one", sorted([{ at: 1, values: { a: 1 } }, { at: 1, values: { a: 2 } }])[0].values.a === 2);
const hit = firstContact(keys, 10, (v) => ((v.h ?? 0) > 60 ? "door|wall" : null));
check("first contact: where the hinge passes 60°", !!hit && Math.abs(hit.at - 1.4) < 1e-9 && hit.what === "door|wall", hit);
check("no contact: null", firstContact(keys, 10, () => null) === null);
// Easing, play modes, CSV.
{
  const { eased, playTime, motionCsv, valuesAt: va } = await import("../src/assembly/motion");
  check("even: half way at half time", eased(0.5, undefined) === 0.5 && eased(0.25, undefined) === 0.25);
  check("smooth: slow at both ends, half way in the middle", eased(0.5, "smooth") === 0.5 && eased(0.1, "smooth") < 0.1 && eased(0.9, "smooth") > 0.9);
  check("hold: nothing until it gets there", eased(0.99, "hold") === 0 && eased(1, "hold") === 1);
  const ks = [{ at: 0, values: { j: 0 } }, { at: 2, values: { j: 90 }, ease: "smooth" as const }, { at: 4, values: { j: 0 }, ease: "hold" as const }];
  check("values eased smoothly", va(ks, 1).j === 45 && va(ks, 0.4).j < 18, va(ks, 0.4));
  check("held: stays until the key", va(ks, 3.9).j === 90 && !va(ks, 4).j);
  check("once: stops at the end", playTime(5, 4, 1, "once").t === 4 && playTime(5, 4, 1, "once").over);
  check("twice as fast", playTime(1, 4, 2, "once").t === 2);
  check("round and round", Math.abs(playTime(5, 4, 1, "loop").t - 1) < 1e-9 && !playTime(5, 4, 1, "loop").over);
  check("there and back", Math.abs(playTime(5, 4, 1, "bounce").t - 3) < 1e-9 && Math.abs(playTime(9, 4, 1, "bounce").t - 1) < 1e-9);
  const csv = motionCsv(ks, 2, (id) => `Joint ${id}`).trim().split("\n");
  check("CSV: a row every half second, the joint named", csv.length === 10 && csv[0] === "time (s),Joint j" && csv[3].startsWith("1,45"), csv);
}
done();
