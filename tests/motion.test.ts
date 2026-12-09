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
done();
