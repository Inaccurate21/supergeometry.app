// The tolerance stack-up: links read as written on a drawing, the worst case and the statistical one, each link's share.
import { check, done } from "./kit";
import { parseLink, stackUp } from "../src/doc/stackup";

const near = (a: number, b: number) => Math.abs(a - b) < 1e-9;
const a = parseLink("50 ±0.1")!;
check("±", a.sign === 1 && a.nominal === 50 && near(a.upper, 0.1) && near(a.lower, -0.1));
const b = parseLink("-20 +0.05/-0.02")!;
check("taken away, upper/lower", b.sign === -1 && near(b.upper, 0.05) && near(b.lower, -0.02));
const c = parseLink("-29.8 0/-0.1")!;
check("0/-0.1, either order", near(c.upper, 0) && near(c.lower, -0.1) && near(parseLink("10 -0.1 0")!.upper, 0));
const h = parseLink("25 H7")!;
check("an ISO 286 zone: 25 H7 is +0.021/0", near(h.upper, 0.021) && near(h.lower, 0));
check("a comma for a point, a plain size", near(parseLink("12,5")!.nominal, 12.5) && parseLink("12")!.upper === 0);
check("not a link", parseLink("abc") === null && parseLink("20 Q9") === null);

// A housing 50 ±0.1 holding a part 20 +0.05/-0.02 and a spacer 29.8 0/-0.1: the gap left.
const r = stackUp([a, b, c]);
check("the nominal gap 0.2", near(r.nominal, 0.2));
check("worst case: 50.1-19.98-29.7 = 0.42 most, 49.9-20.05-29.8 = 0.05 least", near(r.max, 0.42) && near(r.min, 0.05), `${r.min} ${r.max}`);
check("the statistical range is narrower than the worst", r.rss < (r.max - r.min) / 2 && near(r.mean, (r.max + r.min) / 2));
check("shares add up to 1 both ways, the housing's the largest", near(r.share.reduce((s, x) => s + x.worst, 0), 1) && near(r.share.reduce((s, x) => s + x.rss, 0), 1) && r.share[0].worst > r.share[1].worst);
done();
