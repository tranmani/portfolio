import { tone, chime } from "../core/audio";
import { showPanel, toast, h, type Action, type Shell } from "../core/ui";
import { weaponById } from "./content";
import { BONDS, RELICS, relicById } from "./bonds";
import { awakeIcon, relicIcon } from "./art";
import { STAR_DMG, takeStar } from "./constellations";
import { takeRelic } from "./pickups";
import type { World } from "./world";

/**
 * The choices a boss leaves: fusing a constellation (offered when its chest opens)
 * and picking a relic. The caller has already paused the night; done carries on
 * to whatever else is waiting.
 */
export function bossChoice(sh: Shell, w: World, done: () => void): void {
  if (w.starOffer?.length) starPanel(sh, w, done);
  else relicPanel(sh, w, done);
}

function starPanel(sh: Shell, w: World, done: () => void): void {
  chime(523, 5, 0.06);
  const more = Math.round((STAR_DMG - 1) * 100);
  const bonds = BONDS.filter((b) => w.starOffer?.includes(b.id));
  const fuse = bonds.map((b, i): Action => ({
    label: `Fuse ${b.name}`,
    sub: `${weaponById(b.a).awake} and ${weaponById(b.b).awake} become one weapon: a slot opens, and both deal ${more}% more DMG.`,
    icon: awakeIcon(b.a),
    primary: i === 0,
    onClick: () => {
      takeStar(w, b.id);
      tone(784, 0.5, { type: "triangle", vol: 0.08, to: 1568 });
      toast(sh, `${b.name} Constellation! A weapon slot is open.`, 2600);
      done();
    },
  }));
  showPanel(sh, {
    kicker: "Constellation",
    title: "Fuse a Constellation?",
    body: [h("p", { class: "gx-blurb" }, `${fuse.length > 1 ? "These bonds have" : "This bond has"} both weapons evolved. A fused pair counts as one weapon and keeps its bond. A run fuses only one pair.`)],
    actions: [
      ...fuse,
      {
        label: "Not now",
        sub: "Keep them apart. The next boss chest asks again.",
        onClick: () => {
          takeStar(w, null);
          done();
        },
      },
    ],
  });
}

function relicPanel(sh: Shell, w: World, done: () => void): void {
  chime(587, 4, 0.07);
  showPanel(sh, {
    kicker: `Relic ${w.relics.length + 1} of ${RELICS.length}`,
    title: "Boss Relic",
    body: [h("p", { class: "gx-blurb" }, "Pick one. Relics last the whole run.")],
    actions: w.relicOffer.map((id, i) => {
      const r = relicById(id);
      return {
        label: r.name,
        sub: r.text,
        icon: relicIcon(id),
        primary: i === 0,
        onClick: () => {
          takeRelic(w, id);
          tone(988, 0.14, { type: "triangle", vol: 0.08 });
          done();
        },
      };
    }),
  });
}
