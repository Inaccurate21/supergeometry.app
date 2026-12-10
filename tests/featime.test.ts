import { overTime, parseProfile } from "../src/tools/feaTime";
import { check, done } from "./kit";

check("profile on one line", JSON.stringify(parseProfile("0:0, 1:100, 2:250, 3:0")) === JSON.stringify([[0, 0], [1, 100], [2, 250], [3, 0]]), parseProfile("0:0, 1:100, 2:250, 3:0"));
check("profile as CSV with a heading", JSON.stringify(parseProfile("t,N\n0,0\n0.5,40\n1;12,5")) === JSON.stringify([[0, 0], [0.5, 40], [1, 12.5]]), parseProfile("t,N\n0,0\n0.5,40\n1;12,5"));
const r = overTime([[0, 0], [1, 100], [2, 250], [3, 0]], 100, 80, 160)!;
check("stress scales with the force: 200 MPa at 250 N", Math.abs(r.peak.stress - 200) < 1e-9 && r.peak.t === 2 && Math.abs(r.peak.safety - 0.8) < 1e-9, r.peak);
// Over 160 from t where the line 1→2 (80→200) crosses 160 (t=1.667) to where 2→3 (200→0) crosses it (t=2.2).
check("time over yield", Math.abs(r.overYield - (2.2 - 5 / 3)) < 1e-9, r.overYield);
done();
