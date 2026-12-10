// Side bars arranged by holding a button: the order kept with the hidden ones in place, and where a dragged button lands.
import { check, done } from "./kit";
import { mergeOrder, slotAt } from "../src/ui/barOrder";

check("shown ones reordered, a hidden one keeps its place", mergeOrder(["a", "b", "c", "d"], ["d", "a", "c"]).join() === "d,b,a,c", mergeOrder(["a", "b", "c", "d"], ["d", "a", "c"]).join());
check("a new shown id goes last", mergeOrder(["a", "b"], ["b", "a", "z"]).join() === "b,a,z");
const mids = [10, 30, 50, 70];
check("not past a middle: stays", slotAt(mids, 1, 35) === 1);
check("past the next middle: one down", slotAt(mids, 1, 52) === 2);
check("past two: two down", slotAt(mids, 0, 75) === 3);
check("up past one", slotAt(mids, 3, 45) === 2);
check("up to the first", slotAt(mids, 2, 2) === 0);
done();
