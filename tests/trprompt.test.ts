// Run: npx tsx tests/trprompt.test.ts
//
// 2D design's questions in Polish whole (tool tests, batch 6): a question with words in brackets and a default after
// it ("Radius (minus: the long way round) <22.5>") was split at its first bracket - the words in brackets left in
// English; a word as the default (<No>) in Polish too.
import { check, done } from "./kit";
import { trPrompt } from "../src/draft2d/prompt";

check("Promień (minus: dłuższy łuk) <22.5>", trPrompt("Radius (minus: the long way round) <22.5>") === "Promień (minus: dłuższy łuk) <22.5>", trPrompt("Radius (minus: the long way round) <22.5>"));
check("Kąt rozwarcia (stopnie) <90>", trPrompt("Included angle (degrees) <90>") === "Kąt rozwarcia (stopnie) <90>", trPrompt("Included angle (degrees) <90>"));
check("Dopasować skalę? <Nie>", trPrompt("Scale to fit? [Yes/No] <No>") === "Dopasować skalę? <Nie>", trPrompt("Scale to fit? [Yes/No] <No>"));
check("still: Promień <5>", trPrompt("Radius <5>").startsWith("Promień"), trPrompt("Radius <5>"));
check("still: Punkt (Enter: koniec)", !/Enter: done/.test(trPrompt("Point (Enter: done)")), trPrompt("Point (Enter: done)"));
done();
