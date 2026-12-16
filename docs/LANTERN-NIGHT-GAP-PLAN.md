# Lantern Night vs Survivor.io: gaps and plan

Written 2026-12-15. This is a plan only. No code from it has been written yet.

## 0. Scope and ground rules

- **Goal:** list what Survivor.io (Habby, 2022 to now) has that Lantern Night lacks. For each gap, decide whether to adopt it, adapt it, or skip it. Then give a build order.
- **Originality rule:** Lantern Night stays its own game. Borrow genre mechanics only: boss arenas, chest roulettes, chapters and so on. Never copy Survivor.io's names, characters, weapons, art, maps or text. Every new item keeps the lantern-and-night theme.
- **Platform limits:** Lantern Night is a free browser game on a static Astro site. It has no accounts, no ads, no energy and no purchases, and that stays true. Anything that needs a game server, real money or forced daily logins is out of scope.
- **How sure the Survivor.io facts are:** most of them come from fan guides, the fan wiki and store pages (listed in section 7). Many guides date from 2022 to 2023, and the game changes often. Facts marked *(genre knowledge)* come from general familiarity with the game, not from a source. Check them in the game before you copy any exact number.

## 1. Lantern Night today (from the code)

| Area | What exists |
|---|---|
| Run | 15 minutes (`DAWN`). Bosses at 5:00 and 10:00, then a final boss at 15:00. You win by killing the final boss, and the run then goes on into overtime. |
| Modes | Survival (`dusk`), Daily (shared seed, no workshop upgrades), Endless (starts at minute 2) |
| Build | 5 weapon slots (8 weapons, max level 8) and 5 charm slots (10 charms, max level 5, Echo Shell max 2). A max-level weapon plus its paired charm evolves. Evolved weapons get 10 limit-break ranks. |
| Bonds | 8 weapon pairs. Each pair wakes at level 4 on both weapons and doubles when both are evolved. |
| Relics | 10. After each boss you pick one of three. |
| Heroes | 5 keepers. Each has a starting weapon and a flat perk. There are no active skills. |
| Enemies | 7 normal enemy types, elite versions (8x HP, drop a chest), and 4 omen affixes (Swift, Warded, Brood, Leech). |
| Bosses | 3 bosses, each with 1 or 2 patterns: summoning wisps, a bullet ring, and a dash. There are no warnings, no phases and no arena. |
| Events | Bat swarm, Surrounded ring, Wisp swarm, Treasure moth, Ember rain (warning circles), Elite pack, and lantern shrines that give boons |
| Pickups | XP gems (capped at 320 and merged above that), hearts, magnets, chests |
| Map | One endless dark field, lit only by a light radius. It has no obstacles, no props and no edges. |
| Meta | Gold ("embers") buys 8 permanent workshop upgrades. There are 10 difficulty levels (moons), 16 achievements, a codex, and best time. |
| Other | 1 free revive (second wind), 3 rerolls, world and device leaderboards, saves mid-run |

**File-size warning:** `sim.ts` is 991 lines, so it is at the 1000-line limit. `main.ts` is 805 lines and `content.ts` is 589. Section 6, phase 0 splits them before any feature lands.

## 2. Survivor.io in one page

- **Core run:** you move with a joystick and attacks fire on their own. Enemies drop XP, and each level-up offers a choice of 3 skills. You hold up to 6 weapon skills and 6 passive "supply" skills, each with 5 stars. A 5-star weapon plus its paired supply evolves. Some later evolutions merge two skills into one *(genre knowledge)*.
- **Runs are chapters:** each chapter has its own map and enemy set and lasts roughly 6 to 15 minutes. Elites and bosses come at fixed times. Survivor.io has 360+ chapters, each with a harder challenge version.
- **Bosses:** a boss fight closes a wall around the arena. After the kill, the walls turn into loot or energy. Bosses telegraph attacks with red warning lines.
- **Elite and boss chests:** a chest spins a roulette that grants 1 to 5 upgrades. Map pickups include meat (healing), bombs (clear the screen) and magnets (pull all drops on screen).
- **Gear:** 6 equipment slots. The weapon slot sets your basic attack. Pieces have rarities, merge into higher rarities, and unlock extra effects at higher rarity.
- **Other progression:** a talent tree (about 200 nodes), pets (one deployed plus two assists), tech parts (6 per character, each buffs one skill), collectibles with set bonuses, and characters ("survivors") with exclusive skills and awakenings.
- **Modes and events:**
  - Trials and the Mega Challenge: harder reruns of chapters.
  - Ender's Echo: an invincible boss. You deal as much damage as you can in 3 minutes, twice a day, ranked in Novice, Elite and Ace tiers. Seasons run 28 days with a rotating boss.
  - Operation Retreat, a seasonal rotation mode.
  - Survivor Showdown: real-time PvP.
  - Clan features.
- **Retention and money:**
  - Energy: 5 per run, 30 max.
  - Patrol: idle rewards that build up for up to 24 hours. Quick Patrol costs energy.
  - Daily and weekly missions with point chests.
  - A season pass: free and paid tracks, about $19.99.
  - A gacha for gear, a piggy bank, rewarded ads for revives, rerolls and keys.

## 3. Gap list

Verdicts:
- **Adopt:** worth doing as it is.
- **Adapt:** worth doing, changed to fit this game.
- **Skip:** wrong for a free, ad-free browser game.

Priorities: P1 adds the most to feel and play, P3 adds the least.

### 3a. Inside the run

| # | Gap | Survivor.io | Lantern Night | Verdict | Priority |
|---|---|---|---|---|---|
| R1 | Boss arena | Walls close around the fight. Afterwards they turn into loot. | The boss chases you in an open field. You can kite it forever. | **Adapt:** a ring of lantern posts appears around the keeper. Touching the ring hurts. After the kill, the posts burst into XP. | P1 |
| R2 | Boss warnings and phases | Red warning lines before dashes. Each boss has its own patterns. | A dash with no warning, a fixed ring, summons. No HP phases. | **Adopt:** warning lines and circles before every hit, a new pattern at 50% HP, and 3 or 4 patterns per boss. | P1 |
| R3 | Chest roulette | A spin reveals 1, 3 or 5 upgrades. It is a big moment. | A chest grants its reward at once, with only a toast. | **Adapt:** a short reveal panel. Common chests give 1 upgrade, elite chests 1 to 3, boss chests 3 to 5. Luck raises the odds. It must be skippable, and it is seeded so the Daily stays fair. | P1 |
| R4 | Bomb pickup | The bomb clears the screen. | Missing. Only hearts and magnets exist. | **Adopt:** a "Flash Powder" pickup. It kills normal enemies on screen and deals a fixed hit to elites and bosses. Rare drop. | P1 |
| R5 | Props you can break | Supply crates on the map hold pickups. | Missing. The field is empty. | **Adapt:** paper lanterns and shrine urns spawn near the edge of the light. Breaking one gives a heart, magnet, bomb or gold. | P2 |
| R6 | Gold during the run | Coins drop in the run. | Gold comes only from the score at the end. | **Adapt:** a few ember coins drop from elites and props, are shown in the HUD and are added to the run's gold. Keep the score formula. | P2 |
| R7 | More enemy formations | Lines of enemies marching across, rings closing in, mobs that pick a lane | Bat swarm, Surrounded ring, Wisp swarm, ember rain | **Adopt:** 3 new formations: a wall that sweeps across the screen, a spiral, and a closing square with one gap. Mix them into the `nightEvent` rotation. | P2 |
| R8 | Weapon and passive count | About 15+ weapon skills, 6+6 slots | 8 weapons, 10 charms, 5+5 slots | **Adapt:** add 4 weapons (12 in total), each with a charm pairing and 2 bonds. Keep 5+5 slots: picking is the point. | P2 |
| R9 | Fusion of two evolutions | Some evolutions merge two skills | Bonds give pair effects, but there is no fusion | **Adapt:** a "Constellation". When a bond's two weapons are both evolved, the next boss chest offers to fuse them into one stronger weapon, which frees a slot. Optional, at most 1 per run. | P3 |
| R10 | Banish and skip at level-up | Rerolls come from ads or gems | 3 rerolls; no banish or skip | **Adopt:** 2 banishes per run (removes an option from the pool for the rest of the run), and a skip that gives a small heal. Workshop ranks can add more. | P2 |
| R11 | Boss and event warnings | Boss incoming banners and a countdown | A toast, plus "final boss in N min" | **Adopt:** a 5-second boss countdown banner, and an edge marker pointing at elites and treasure moths when they are off screen. | P1 |

### 3b. Stages and modes

| # | Gap | Survivor.io | Lantern Night | Verdict | Priority |
|---|---|---|---|---|---|
| M1 | Chapter campaign | Hundreds of chapters, each with its own map, enemy mix and bosses | One map; difficulty is the 10 moons | **Adapt:** 6 "Nights", each with its own floor art, light colour, map type, enemy mix, 3 bosses and one rule. Example rule: fog shrinks the light radius. Winning a Night unlocks the next. The moons stay as difficulty inside each Night. | P1 |
| M2 | Map shapes | Open maps, plus narrow corridor and vertical maps | One endless open field | **Adapt:** besides open, 2 shapes: a "Bridge" corridor (wide, endless along one axis) and a "Courtyard" (a large box with pillars that block movement). Each Night uses one shape. | P2 |
| M3 | Milestone rewards | Chests at 5, 10 and 15 minutes in each chapter | Gold from score only | **Adapt:** first-time milestone gold at 5, 10 and 15 minutes per Night per moon, shown as three lanterns on the Night card. | P2 |
| M4 | Boss damage race | Ender's Echo: an invincible boss, a 3-minute limit, a leaderboard | Missing | **Adopt:** a "Long Shadow" mode. 3 minutes against one invincible boss with a fixed build draft, scored on damage. One more ranked board: the existing leaderboard code already handles several modes. | P2 |
| M5 | Rotating challenges | Trials, Mega Challenge, seasonal rotation | The Daily uses a shared seed with fixed rules | **Adapt:** a weekly challenge: a seeded mix of 2 or 3 rules (only one weapon type, double elites, no healing...) on its own weekly board. | P3 |
| M6 | PvP and clans | Real-time Showdown, clans | None | **Skip:** these need a game server and accounts. | n/a |

### 3c. Progression between runs

| # | Gap | Survivor.io | Lantern Night | Verdict | Priority |
|---|---|---|---|---|---|
| P1 | Gear loadout | 6 slots, rarities, merging, a weapon slot that sets the basic attack | Only 8 flat workshop ranks | **Adapt:** "Trinkets": 3 slots chosen before a run. About 12 trinkets with small rules, for example "+1 projectile on your starting weapon" or "magnets also heal". You unlock them with achievements and Night clears, not drops or gacha. Ranks cost gold. The Daily ignores them, like the workshop. | P2 |
| P2 | Hero skills | Each survivor has an exclusive skill and an awakening | Keepers differ only by starting weapon and a perk | **Adopt:** one active "Lantern skill" per keeper, on a cooldown, with an on-screen button and the Space key. Examples: Wren flares the light radius, Oren dashes, Bram makes a short shield. Leveled by keeper wins. | P1 |
| P3 | Companion | Pets fight beside you and assists add stats | None | **Adapt:** one companion moth, chosen in the menu. Few of them (3 or 4), each with one behaviour: picks up gems, pulses slow, blocks a shot. They unlock through achievements. | P3 |
| P4 | Talent tree | About 200 nodes | 8 workshop upgrades, 31 ranks in total | **Adapt:** add 6 to 8 workshop rows, each a choice of two at rank 3 (a small fork), so the gold sink lasts longer. | P3 |
| P5 | Missions | Daily and weekly missions with point chests | 16 one-time achievements | **Adapt:** 3 daily tasks plus 1 weekly task, stored only on this device, that pay gold. Missing a day costs nothing and nothing nags you. | P3 |
| P6 | Collectibles, tech parts | Set bonuses, skill-specific parts | Codex only | **Skip:** they would add system weight on top of trinkets for little play value. A codex completion bonus (for example +1 reroll) is enough. | P3 |
| P7 | Energy, patrol, pass, gacha, ads, piggy bank | The main way Survivor.io makes money | None, and promised none on the page | **Skip:** they break the "No energy, no timers, no ads" promise in `catalog.ts`. | n/a |

### 3d. Feel and presentation

| # | Gap | Verdict | Priority |
|---|---|---|---|
| F1 | Bigger evolution moment: Survivor.io has a full-screen evolve reveal | **Adopt:** a short slow-down, the weapon icon morphing, and a sound | P2 |
| F2 | A boss intro card with name and title | **Adopt:** a 1-second banner shown with R11 | P1 |
| F3 | Kill counter and gold counter in the HUD | **Adopt:** show both near the timer | P2 |
| F4 | Haptics on phones | **Adopt:** `navigator.vibrate` on hurt, a boss kill and an evolve, with a setting to turn it off | P3 |

## 4. What not to borrow, and why

- Energy, idle patrol, gacha gear, a paid pass and ad revives. The game page promises "No energy, no timers, no ads", and the portfolio relies on that promise.
- A "power wall" where gear decides success. The workshop, trinkets and companions must stay small enough that skill and the build matter more. Target: a maxed meta adds no more than about +40% effective power.
- Hundreds of chapters. Six hand-made Nights beat sixty reskins.
- Real-time PvP and clans: no server, no accounts.

## 5. Order of work

Each phase is one shippable commit or a small group of commits. Each one passes the gates in section 6 and gets its own Codex review (at most 5 rounds).

Status:

- Phase 0 shipped (`d3fa76a`).
- Phase 1 shipped as rules generation 3. It is live for the Daily from 2026-12-16; Survival and Endless use it at once.
  - Eight attack patterns, each shown before it lands. Every boss has its own set and enrages below half health.
  - The arena ring is a wall that does no damage. While it stands, the spawn rate drops to a fifth, and elites and night events wait.
  - The top of the screen shows a countdown, a name card and arrows to off-screen elites. The Bestiary lists each boss's title and attacks.
  - Flash Powder clears the visible area. In the Daily it clears a fixed 640 by 640 box, the same on every screen.
  - A boss that winds up off screen turns its arrow red, and a live region reads the boss name and title aloud.
  - Balance bot results, gen 2 against gen 3 over 15 minutes of dusk:
    - Moon 0: 24/30 wins for gen 2, 26/30 for gen 3.
    - Moon 4: 18/20 for gen 2, 20/20 for gen 3.
- Phase 2 shipped as rules generation 4. It is live for the Daily from 2026-12-18; Survival and Endless use it at once.
  - Chests open on a reveal screen. Each prize spins on a reel of the keeper's own icons and lands in turn. "Reveal all" skips to the end. Reduced motion shows the result at once.
  - Elite chests hold 1 to 3 prizes and boss chests 3 to 5, with luck raising the odds. A slot with nothing left to rank up pays 400 score. A maxed build gets a full heal and 400 per slot, never less than 800.
  - An evolution holds the night still for 0.8 s with a gold edge, then the chest opens. The weapon's icon grows into its evolved painting. The 8 evolved paintings sit in `evo/`, so the loading screen does not wait for them.
  - Level-ups get two banishes per run and a Skip. A banished choice never comes back that run, and its slot refills at once.
  - The top right of the HUD counts kills and the score the run has earned so far.
  - An unopened chest survives a reload: the save keeps the reveal queue.
  - Balance bot results, gen 3 against gen 4 over 15 minutes of dusk, 12 seeds:
    - Moon 0: 41/48 wins for both.
    - Moon 3: 47/48 wins for both.
- Phase 3 shipped as rules generation 5. It is live for the Daily from 2026-12-20; Survival and Endless use it at once.
  - Each keeper has one Lantern skill on a round button at the lower right, or Space. Wren has Sunburst, Oren Vault, Bram Bell Ward, Ivy Overgrowth and Sable Firefly Call.
  - A skill starts the night half charged. A sweep shows the cooldown, the last seconds count down, and the button glows when it is ready. A press that comes too early shakes the button.
  - A touch casts on release over the button, so a thumb can slide off to cancel. A second finger can cast while the first one steers.
  - Skills level up with wins on that keeper: level 2 at 1 win, then 3, 6 and 10 wins for levels 3 to 5. Each level makes the skill stronger and its cooldown shorter. The Daily plays every skill at level 1.
  - The hero list and the inventory show the skill, its level and the wins needed for the next level.
  - A save in the middle of a cast keeps the skill's waves, arrows and fireflies, and a Vault leap finishes after a reload.
  - From generation 5 the particles draw from their own random stream, so a reload no longer shifts the night's rolls.
  - Warning arrows move clear of the skill button.
  - Balance bot results, gen 4 against gen 5 over 15 minutes of dusk, 4 seeds per keeper:
    - Moon 0: 16/20 wins for gen 4, 17/20 for gen 5.
    - Moon 4: 18/20 for gen 4, 19/20 for gen 5 at skill level 1, 20/20 at level 5.
  - Open: the Daily board is keyed by date only. A tab left open across the 2026-12-20 cutover could post a gen 4 Daily to the gen 5 board. A fix needs the shared scores Worker to version Daily boards for all 7 games.
- Phase 4 shipped as rules generation 6. It is live for the Daily from 2026-12-22; Survival and Endless use it at once.
  - Survival is now a campaign of three Nights. The Meadow is Night 1 and plays exactly as before, so old replays and saves still match.
  - Night 2, Mistbridge, is a bridge deck 480 wide over dark water, endless along its length. Shadows walk in from both ends. River mist cuts the light by 20%. Its bosses are the Moth Queen, the Ferryman and the River Wyrm.
  - Night 3, Hollow Court, is a walled yard 2000 by 2000 with stone pillars that block the keeper and every walker. Marked elites come twice as often. Its bosses are the Hollow Warden, the Gargoyle and the Hollow King.
  - Winning a Night opens the next. Each Night has its own board (`dusk`, `dusk2`, `dusk3`), and the Daily draws a Night as well as a keeper.
  - The Night card shows three lanterns per moon: 5 minutes, 10 minutes and a win. Each pays gold once, and harder moons pay more.
  - Three formations join the night events: a wall with one gap that sweeps in, a two-armed spiral that closes in, and a closing box with one gap. On the bridge and in the court they are built only on the ground.
  - The arena ring moves so that it stands on the deck or in the yard. In a court corner the walls bound the part of the ring outside the yard. A boss's leap lands clear of the pillars, and a charge stops at a rail or a pillar.
  - Pillars and shadows are drawn by depth. A pillar in front of the keeper turns half transparent.
  - The Night art loads only when a Night is played, so the loading screen does not wait for it.
  - Balance bot results over 15 minutes at moon 0, 14 seeds per keeper:
    - Mistbridge: 59/70 wins.
    - Hollow Court: 45/70 wins.
  - Open: the scores Worker must be redeployed (`npx wrangler deploy` in `workers/scores`) to accept the `dusk2` and `dusk3` boards. Until then, those world boards stay empty, and the game keeps its device board.
- Phase 5 shipped as rules generation 7. It is live for the Daily from 2026-12-24; Survival and Endless use it at once.
  - Four new weapons join the level-up offers:
    - Storm Jar: lightning that jumps from shadow to shadow. Evolved, it jumps twice as often, and every jump shocks the shadows around its target.
    - Moonbeam: a band of moonlight aimed at the nearest shadow that burns everything along it. Evolved, three more beams join it in a cross, and every beam lasts 25% longer.
    - Moon Pool: a thrown jar leaves a pool that slows shadows by 40% and burns them. Evolved, a landing pool roots the shadows under it; bosses are only slowed.
    - Paper Seals: seals circle the keeper and burst when a shadow or a shot touches them, then come back. Evolved, the bursts are bigger and a seal comes back in two-thirds of the time.
  - Six bonds pair them with old weapons: Conductor, Mirror Seal, Charged Swarm, Star Pool, Light Arrows and Temple Bell. They wake at level 4 like the others, and the synergies guide lists them.
  - Props: paper lanterns and shrine urns stand at the edge of the light, at most three at a time. Walking into one breaks it for loot: a heart, a magnet, a flash of powder or coins. A lantern leans to hearts and magnets, an urn to coins. A prop beyond the screen gets an edge arrow, like a shrine, placed clear of the HUD.
  - Run gold: shadows, elites and bosses drop ember coins, and props hold some too. Coins on the ground are capped at 40 stacks; past that, a new drop joins a nearby stack or moves the farthest one to it. The coins picked up are added to the gold at the end of the run.
  - Live Moonbeams and Moon Pools survive a save and reload.
  - Balance bot results, gen 6 against gen 7 over 15 minutes of dusk:
    - Moon 0, 6 seeds per keeper: 30/30 wins for gen 6, 27/30 for gen 7.
    - Moon 3, 4 seeds per keeper: 19/20 for gen 6, 19/20 for gen 7.
- Phase 6 shipped: the Long Shadow mode, id `shadow`, on the newest rules (generation 7).
  - Three minutes in the boss ring against the Eclipse, which cannot fall. The score is the damage dealt to it.
  - The build comes from a draft on a fixed clock instead of XP: five picks before the fight, then one every 8 seconds, 27 in all. The top bar fills toward the next pick, and the pick panel reads "Pick n of 27".
  - The Eclipse sheds a big chest at 1:00 and 2:00, across the ring from the keeper, and enrages at 1:30. Its touch is 16, scaled for a fresh keeper; all its attacks scale from that.
  - A shed chest off the screen gets a gold edge arrow. The Bestiary opens the Eclipse's entry once met (`meta.met`), since it cannot be killed here. Moth Lure is offered only at rank 1 (`draftBanned`), and chests skip it.
  - There is no crowd, no props and no coins, and the boss's shades drop no XP. Shrines wait while the ring stands.
  - The difficulty is fixed at moon 3, so the board holds comparable runs. Workshop upgrades and skill levels count.
  - The HUD counts down the three minutes with the damage under it. The boss bar shows the time left, with the enrage mark at the middle.
  - The end screen shows the damage, the damage per second, the time, the picks and the gold. Gold is one per 800 damage.
  - Like the Daily, the mode plays at one fixed reach (`RACE_VIEW` in `world.ts`), so aim and Flash Powder never depend on the screen size.
  - Score and gold come from one place (`score.ts`), so the HUD gold counter, the pause screen and the results always agree. A chest or level-up never offers score here: a chest slot with nothing to rank up heals instead, and the "+500 score" pick is left out.
  - The opening draft opens before the first step, and the intro toast waits until it closes.
  - Balance bot results (`tests/lantern-shadow-balance.ts`), 20 seeds per keeper at skill level 1, at the fixed reach: damage from about 7,000 to 72,000, about 24,000 on average; 95 of 100 runs last the three minutes (Wren, the frailest, 17 of 20). A keeper that stands still falls in about 10 seconds.
  - Open: the scores Worker must be redeployed to accept the `shadow` board, as for `dusk2` and `dusk3`. Until then the game keeps its device board.
- Phase 7 shipped: trinkets, workshop forks and tasks. The run rules did not change, so there is no new generation, and the Daily ignores all three.
  - Trinkets: twelve keepsakes, each with three ranks bought with gold (150 then 300). One slot is open from the start, a second after the first dawn, a third after winning Night 2. Three are owned from the start; the others come from achievements and Nights, and the menu marks a new one until the Trinkets panel has been opened. A locked trinket shows grey with how to win it.
    - Brass Thimble (first weapon starts higher), Glass Bead (hearts heal more), Night Map (more XP), Candle Stub (once a run, a killing blow leaves some HP), Lodestone (a magnet heals), Bell Charm (an elite kill heals), Ember Purse (coins pay more), Ink Pot (more banishes), Iron Locket (less damage below 30% HP), Star Chart (a chance of one more chest prize), Lantern Hook (Flash Powder drops more often), Sun Pin (the skill starts ready and cools faster).
    - The hero list shows what is worn and opens the Trinkets panel; the trinkets go into Survival, Endless and Long Shadow.
  - Workshop forks: six new rows with four ranks each (Keen edge, Warm coat, Tallow, Ledger, Study, Second thoughts). Ranks 1 and 2 buy the base bonus; rank 3 picks one of two paths, and rank 4 raises it. The path can be switched later for free and keeps its ranks. Head start (extra opening picks) does not apply in Long Shadow.
  - Tasks: three daily tasks and one weekly task, the same for every player on a given day or ISO week. Any run counts, in any mode, even one left early. A finished task pays its gold once, at the end of that run; the results list it. A daily task pays 30 to 50 gold, a weekly one 300. The Tasks panel shows the progress and the time until new tasks.
  - New art: 12 trinket paintings (`t-*`) and 6 workshop paintings (`u-*`), in `gear/` so the boot preload skips them.
  - Gold is counted in whole percents (the Ember Purse and the Ledger), and the results split the gold into coins, the Ledger's share and tasks.
  - The Trinkets panel opened on the way into Long Shadow marks the four trinkets that do nothing there (no XP gems, magnets, coins or elites).
  - Several tabs: the profile follows saves made in another tab, and a purchase or payout first re-reads the stored profile, so no tab writes older gold over newer. A stale offer redraws instead of charging. A run carries an id in its save: when another tab continues or finishes that run, this tab stops it ("Playing in another tab"), so it is never banked twice (`run-tabs.ts`).
  - Balance bot results (`tests/lantern-gear-balance.ts`), the same seeds with no gear, with the old workshop maxed, and with everything maxed:
    - Night 1, moon 4, 4 seeds per keeper: 20/20 wins in all three; the all-gear run lost one.
    - Night 3, moon 0: 17/20 wins with no gear, 18/20 with the workshop, 20/20 with all gear.
    - Long Shadow: about 24,400 damage with no gear, 40,700 with the old workshop, and 45,200 to 46,400 with all gear. Phase 7 adds about 11 to 14% on top of the old workshop.
- Phase 8a shipped: haptics (F4) and the Weekly challenge (M5). Companions, constellations and Nights 4 to 6 followed as 8b, 8c and 8d.
  - Haptics: short vibrations on hits, boss kills, evolutions and other big moments, on devices that can vibrate. A "Vibration" row in the pause menu turns it off for every game; it changes in place and follows a change made in another tab.
  - Weekly: one run per ISO week, the same for everyone. It draws a Night and three of seven edicts (Swarm, Marked, Glass Lantern, Drought, Restless, Narrow Light, Bulwark) from the week, at difficulty 2, with no upgrades or trinkets and skills at level 1. The player picks the hero. Glass Lantern and Drought never come together.
  - Edicts change enemy numbers, HP, speed and elites, XP, hearts and healing over time. They also reach formations and treasure moths. Under Drought the Ward blessing and Sunrise are described and played without passive healing.
  - The Weekly has its own world board (`weekly:<ISO week>`). A run dealt on Sunday can still be finished and posted on Monday (UTC); the leaderboards then show last week's board under this week's. After that the run is kept on this device only.
  - A Weekly run saves in its own slot (`save-weekly:lantern-night`), so a page from before the Weekly never reads or overwrites it.
  - The scores Worker needs a redeploy to accept the weekly boards (`workers/scores`).
- Phase 8b shipped: companions (P3). One moth flies with the keeper. It is chosen in a "Companion" row on the hero screen, next to Trinkets.
  - Four moths, each won by one achievement and each with one behaviour:
    - Gilded Gleaner (Gilded wings): flies out for XP gems up to 320 away and sends each cluster to the keeper. It idles in Long Shadow, which has no XP.
    - Hush Moth (No hit): every 6 seconds, when a shadow is near, a pulse slows the shadows within 140 for 2 seconds.
    - Crest Moth (Steady hands): takes one hit, then needs 15 seconds to ready its shield again. A ring around it shows when the shield is ready.
    - Cinder Moth (Lamplight): darts at the nearest shadow within 200 and bites it about once a second. The bite grows with Might and level and never crits.
  - The companion goes into Survival, Endless and Long Shadow. The Daily and the Weekly leave it at home, like trinkets. It travels in the run's upgrade levels (`p:<id>`), so a saved run flies the same moth after a reload.
  - The companion logic uses no random numbers, so it never shifts the run's seed.
  - The achievements list names what each achievement wins. The achievement message names the trinkets and companions it unlocks. An achievement earned as a run ends appears on the results screen.
  - Balance bot results (`tests/lantern-gear-balance.ts`, with a companion added on top of all gear), Night 3, moon 0, 4 seeds per keeper:
    - Night wins stay at 19 or 20 of 20 with every moth.
    - Long Shadow damage: all gear 45,200; with Hush 48,900 (+8%); with Cinder 51,300 (+13%); Gleaner and Crest add nothing there. The Cinder bite was lowered from 14 to 11. That barely moved the figure, because the Cinder's kills change the drops and so the rest of the run. The figure is mostly that change, not bite damage.
- Phase 8c shipped: constellations (R9).
  - When a bond's two weapons are both evolved, the next boss chest offers to fuse them. This covers Night bosses, Endless bosses and the big Long Shadow chests. A panel lists every eligible bond, with "Not now" as the last choice. A refusal is asked again at the next boss chest. A run fuses at most one pair.
  - A fused pair fills one weapon slot, so a sixth weapon can be drafted. Both weapons keep firing, keep their bond and their limit breaks, and deal 25% more damage.
  - The HUD shows the fused pair first, inside a gold frame with a star. The inventory and the build screen list it as "Constellation: <bond>". The synergies guide explains the rule. A new achievement, "Constellation", is earned by fusing a pair.
  - The offer comes after the chest reveal and before the relic choice, and a reload asks again in the same order. From generation 8 a boss's relic choice comes when its chest is opened, after the constellation; a chest left on the ground keeps its relic, and later bosses' relics are not held up by it. The fusion offer itself uses no random numbers, so the run's seed is not shifted.
  - A fused pair counts as one slot everywhere: in the draft's weapon count, in the Full Pack achievement, and in the HUD, which keeps its text clear of a sixth weapon icon.
  - Rules generation 8. The Daily switches on 2026-12-26 and the Weekly at the start of ISO week 2026-W53 (2026-12-28), so no board mixes two rule sets. Survival, Endless and Long Shadow use generation 8 now. A Weekly run saved under the old rules cannot be continued after the switch, the same as the Daily.
  - Old pages are kept off the new boards. Each post now carries its rules generation, and the scores Worker refuses a Daily or Weekly post from older rules than its board (the `RULES` table in `workers/scores/index.js`, which the tests hold to `rulesFor`). The device board is also keyed by generation from the switch (`src/games/core/board-rules.ts`), so a tab left open on an older page cannot change the new board's ranking either. The server check needs the Worker redeploy.
  - Balance bot results (`tests/lantern-star-balance.ts`, the same generation-8 seeds kept apart and fused), moon 4, 3 seeds per keeper: Night 1 wins are 13 of 15 both ways (4 runs fused). Endless lasts 1179 s both ways, with 19,049 kills kept apart and 19,067 fused (3 runs fused). Long Shadow stays at 27,329. A fusion is a late reward, not a power spike. The wins fell from 15 to 13 of 15 when the relic moved to the chest: the bot does not walk to chests on purpose, so it now takes some relics later than a player would.
- Phase 8d shipped: Nights 4 to 6, the last of the Survival campaign.
  - Night 4, Ember Waste (shadows +75% health, +30% damage; bosses Gargoyle, Eclipse, then the new Cinder Queen). Ash fall: from 0:45 burning ash lands near the keeper every 6 seconds, every 3.5 by the dawn, with a 1.4 second warning circle. It hurts the keeper and burns away about a third of the health of any shadow it lands on, so a keeper can lead shadows into it. Falls come 50% further apart during a boss fight.
  - Night 5, Tolling Bridge (+100% health, +40% damage; Ferryman, Wyrm, then the new Bell Ringer). The bell: from 1:00 it tolls every 75 seconds, and for 8 seconds shadows come three times as fast, with a crowd cap 25% higher. A toast and a sound announce it, and the bell waits while a boss is alive.
  - Night 6, The Dark Throne (+130% health, +50% damage; Hollow King, Warden, then the new Umbra). Failing light: the keeper's light shrinks through the night, up to 45% smaller, and each boss felled gives back 20% at once, even when the light is at its smallest.
  - Each new Night has its own floor art, the three new bosses have portraits, telegraphs and bestiary entries, and each rule has its own sound and toasts.
  - A final boss met earlier in a later Night (the Hollow King as Night 6's first boss) is held to middle-boss damage, 22 a hit. Final bosses keep their own damage, and Nights 1 to 3 are unchanged.
  - New achievement "Last dawn": win The Dark Throne.
  - On Nights 4 to 6 a flying boss (Umbra, the Ferryman) still flies over the stone, but its charge from clear ground stops at the first rail or pillar, as a walker's does. The race Nights keep the old charge, as their boards' rules generation is unchanged.
  - A run on Nights 4 to 6 saves to a slot of its own (`save-late`), so a page from before them cannot read it as Night 1 and save over it. Continue picks the newest run in any slot. A run left open in another tab plays on there after a newer run replaces it, but it no longer saves over the newer run. The replaced mark is kept beside each slot (`save-late:lantern-night:replaced`), so a newer run that later reuses the slot does not clear it.
  - The Daily and the Weekly still draw only Nights 1 to 3. They are races played without workshop upgrades, and the bot shows Nights 4 to 6 are built for a keeper who has them. So there is no new rules generation, and no board changes. The scores Worker has Survival boards for Nights 4 to 6 (`dusk4` to `dusk6`), which need the Worker redeploy.
  - Balance bot results (`tests/lantern-night-balance.ts`, moon 0, every keeper with 2 seeds, so 10 runs per row, each given 20 minutes 30 seconds), wins with no upgrades / workshop / all gear: Night 4 2, 10, 10; Night 5 7, 10, 10; Night 6 1, 8, 10. No run was left unfinished. Ungeared deaths gather at the 5:00 boss, so these Nights are built for a keeper who has used the workshop. The last Night is the hardest, and the only one a maxed workshop does not always win. A test holds a maxed-workshop keeper alive or winning past 400 kills on each of the three Nights.

| Phase | Contents | Why this order |
|---|---|---|
| 0 | File split (see 6.1). No behaviour change. | `sim.ts` is at the 1000-line limit. |
| 1 | R2 boss warnings and phases, R1 boss arena, R11 and F2 banners, R4 bomb | Fixes the weakest part of play today: bosses you can just kite. |
| 2 | R3 chest reveal, R10 banish and skip, F1 evolution moment, F3 HUD counters | Makes the build moments feel big. |
| 3 | P2 keeper Lantern skills | Gives the heroes their own identity. Needs the HUD button pattern. |
| 4 | M1 Nights (first 3 Nights), M2 Bridge and Courtyard shapes, M3 milestones, R7 formations | The big content step. Use the new boss patterns from phase 1. |
| 5 | R8 four new weapons plus bonds, R5 props, R6 run gold | More build variety for the new Nights. |
| 6 | M4 Long Shadow mode | Small scope, and it reuses the leaderboard. |
| 7 | P1 trinkets, P4 workshop forks, P5 tasks | Meta depth after the content exists. |
| 8 | Nights 4 to 6, R9 constellations, M5 weekly, P3 companions, F4 haptics | Polish and longer-term content. |

## 6. How to build it

### 6.1 Phase 0: split before adding

- `sim.ts` (991): move boss logic (`bossAct`, `orb`, the new patterns) to `bosses.ts`, shots and rings to `shots.ts`, and pickups (`dropGem`, items, magnet, bomb) to `pickups.ts`. Keep `sim.ts` for the world shape, the step loop and hits.
- `main.ts` (805): move the panels (workshop, achievements, moons, relic, pause) to `panels.ts`, and the end-of-run and rewards code to `results.ts`.
- `content.ts` (589): move enemies, scaling and moons to `enemies.ts`. New Night data goes to `nights.ts`.
- Check: the existing 171 tests pass unchanged, and a seeded replay matches. Add a test that runs 60 s of a fixed seed and compares the world hash before and after the split.

### 6.2 Data first

All new content goes in data tables, the same way `WEAPONS`, `BONDS` and `RELICS` work now. That way the synergies guide (`synergies.ts`) and the codex can list it without new UI code.

- `BOSSES`: `{ kind, name, title, patterns: PatternId[], phase2: PatternId[], arenaR }`
- `PATTERNS`: dash with a warning line, ring, spiral, slam with a warning circle, summon, beam sweep. Each one has `tele` (warning seconds), `cd` and a damage factor.
- `NIGHTS`: `{ id, name, floor, light, shape: "open" | "bridge" | "court", mix: [EnemyKind, weight][], bosses: [k, k, k], rule?: RuleId }`
- `TRINKETS`, `SKILLS` (keeper Lantern skills), `TASKS`

### 6.3 Determinism and the Daily

- Every new random roll (chest reveal count, prop drops, formation choice) uses the world's seeded `Rand`, so a Daily seed plays the same for everyone.
- The Daily keeps ignoring meta power (workshop, trinkets, companion). It may pick a Night by seed.
- Bump the daily rules version (`NEW_RULES_DAY` / `gen`) on the day phase 1 ships, so older saved daily runs keep the rules they started with.

### 6.4 Saves

- New world fields need defaults in the resume path (`main.ts` load, about line 160). Old saves must load. Add a test that loads a saved world from today's build.
- New meta fields (`trinkets`, `nights`, `tasks`, `skillXp`) are read with type guards, the way `embers` and `shop` are now.

### 6.5 Leaderboards

- Survival boards: rank per Night, or keep one board for Night 1 only. Recommendation: one board per Night, behind tabs (the boards panel already has mode tabs).
- Long Shadow: a new ranked mode id `shadow`, with the score being damage.
- Weekly challenge: mode id `weekly`, keyed by ISO week the way the daily is keyed by day.

### 6.6 Art and sound

- New sprites (bosses, trinkets, props, floors) follow the game-art skill: Codex `image_gen` masters plus local finishing, with the same palette as the current `art.ts` assets.
- New sounds use the existing `tone`, `chime` and `noise` in `core/audio`.

### 6.7 Gates for every phase (on VM100)

```
npx tsc --noEmit
npx tsc --noEmit --noUnusedLocals        # baseline 6, must not grow
OFFLOAD_LOCAL=1 npx vitest run
npx astro check
OFFLOAD_LOCAL=1 npm run build
node scripts/a11y.mjs
```

Also:
- A Playwright pass at 390 px and 1280 px, plus the OnePlus (`adb -s d26b34d2`) for touch and the performance of the boss arena with 300 enemies.
- Keep 60 fps on the OnePlus during a boss with an elite pack.

### 6.8 Balance checks

- Extend the existing bot and balance harness (`tests/lantern-bot.ts`, `tests/lantern-balance.ts`): a bot that walks in circles must still die on moon 0 before 15:00 with no upgrades, and a scripted good build must win moon 0.
- Track win time and deaths per boss in a local debug overlay while tuning.

## 7. Phone playtest, 2026-12-16

Played on the OnePlus 7 Pro, installed from Chrome as a home screen app (Install app), by hand and with a touch bot over Chrome DevTools. Three runs of Night 1 with Wren: died at 3:47 (level 6, 614 kills, score 3731), at 1:23, and after about two minutes with one revive (level 9; the bot only kites in a circle). The shadow wall event, a lantern shrine, a treasure enemy and bonds on the level up cards all showed up and read clearly.

### 7a. Fixed in the same change

- **The installed app was a web page.** It showed the portfolio header (Work, Games, CV, Contact) and the boxed page frame, and the bottom of the menu (Achievements) sat below the screen. An installed game now always covers the screen, never asks for native full screen (that only added Chrome's "drag from the top to exit" hint), and hides the full screen button and its F key. Chrome moving a loaded tab into the app window, or back, switches the layout without a reload.
- **How to play was out of reach in the app.** The cards under the stage are covered for good there, and Deepwell has no in-game help. A "?" button in the top bar now opens the How to play and About cards in a dialog. It pauses a run first, and keys pressed in it stay out of the game.
- **Auto-post could not be turned off before a run in the app.** The toggle lived only under the page boards. The in-game Leaderboard panel now has it too.
- **The app icon was the default Astro logo.** Each game now has its own icon at 192 and 512 pixels, plus maskable copies that keep the art inside Android's round mask (`scripts/game-icons.py`). Lantern Night has a painted icon of Wren with her lantern; the other games use the middle of their covers.

### 7b. Still open, next candidates

- **Done in L7 (see 8d).** ~~The menu is a long list, not a lobby.~~ Survivor.io opens on a lobby: the chapter picture and a big Play button in the middle, with tabs along the bottom (shop, equipment, evolve, challenges). Ours is twelve stacked buttons. A lobby screen with the current Night's art, one Play button and a bottom tab bar (Play, Keeper, Workshop, Boards) would make the meta layers look as deep as they are.
- **Done (see 8d).** ~~Hero select is a wall of text.~~ Five cards with three lines of rules each. Show the portrait large, the starting weapon icon and the skill name, and move the numbers behind a tap.
- **Done in rules generation 12 (see 8d).** ~~The first three minutes feel thin on a phone.~~ Level 6 at 3:00 and loose crowds next to Survivor.io's packed rings. Measure kills and level per minute with the balance bot on Night 1, then try a denser early spawn curve and a slightly cheaper early XP curve, keeping the 5:00 boss where it is.
- **Done in generations 9 and 12 (see 8d).** ~~XP is left on the ground.~~ Many gems stayed behind while kiting. Survivor.io pulls them in with its magnet drop and a larger base pickup radius. Try a small base pickup increase, or a magnet drop on elites.
- **Checked, nothing to fix (see 8d).** ~~Chest reveal.~~ On the phone screenshots the chest card looked static. Check that the phase 2 reveal plays at the phone's frame rate before calling this done.

## 8. Long-term depth and reasons to come back (from 2026-12-16)

Owner, 2026-12-16: "the game should be deep take months to be done with it, and not be tired after 1 play, it should have element to keep user to comeback like survivor.io".

### 8a. Where it stands

Measured on the code on 2026-12-16:

- The whole gold sink is 12,045 gold: the workshop 3,045, the forks 3,600, trinket ranks 5,400.
- A won Night pays about 500 gold from score (one per 200 points), plus coins, lanterns and tasks. So a player who wins maxes every gold sink in about 20 good runs.
- After that the only long goal left is the moon ladder: 6 Nights by 10 moons, 60 steps. It shows only as a difficulty number in a picker. Nothing marks the ladder as progress, and climbing it pays nothing new.
- The things that bring a player back today are 3 daily tasks, 1 weekly task, the Daily, the Weekly and the boards. All of them pay plain gold, which stops mattering once the sinks are full.

Survivor.io keeps players for months with five things: a long gear grind (rarities, merging), hero levels and awakening, a chapter map where each step is a visible reward, daily sign-in gifts, and seasons with a reward track. The paid parts (energy, gacha, paid pass) stay out, as section 4 says. The shapes can come in, as long as the page promise holds: no energy, no timers that block play, no ads, and missing a day never costs anything.

### 8b. Rules for every layer

- **Power budget.** All meta power together stays within about +40% effective power over a fresh keeper (section 4). New layers mostly unlock choices and looks, not raw numbers. Every stat a layer adds is small and listed in its phase.
- **Race boards stay fair.** The Daily, the Weekly and Long Shadow ignore every new stat, as they already ignore the workshop.
- **No punishment for absence.** Nothing resets because a day was missed. Nothing counts down to a loss. A season that ends keeps everything already earned, and its track is free.
- **Everything on this device,** in the meta save, with the same versioned loader and the same tests as the workshop.

### 8c. The layers, in order

| Phase | Layer | What it is | Why it keeps people |
|---|---|---|---|
| L0 | Early pacing (rules generation 9) | Base pickup reach up from 42. Humans leave XP behind while kiting: the bot reaches level 10 at 3:00, a human on a phone reached level 6. Measure with the pacing probe first. | The first minutes decide whether a new player stays. |
| L1 | Keeper mastery | Each keeper levels from 1 to 30 with mastery XP from every run (score based). Each level pays gold; levels 10, 20 and 30 give a small keeper-only stat; levels 5, 15 and 25 unlock a lantern flame colour; level 30 a gold portrait frame. About 50 to 80 runs to master one keeper, so the five take months. | A long, visible track per hero, as Survivor.io hero levels. Gives each keeper a reason to be played. |
| L2 | The ladder as a campaign | The 60 Night-and-moon steps become a stage map in the Night panel. The first win of each stage opens a stage chest: gold scaled by the stage, plus shards from moon 3 up. Stars are the three lanterns already kept. | Turns the moon number into the chapter map, where every step is a reward you can see. |
| L3 | Shards and starred trinkets | Shards come from stage chests, bosses on moon 3 and up, and the season track. Trinkets get ranks 4 and 5 ("starred"), which cost shards and gold and add a second, small part to each trinket's rule. | A gear grind that lasts, without drops you can buy or gacha. |
| L4 | Lantern calendar | Every day with at least one finished run of a minute or more (the same floor as mastery XP, so a quick quit does not count) lights the next lamp of a 7-lamp calendar. It counts days played, never a streak, so a missed day costs nothing. Lamp 7 gives shards and a flame colour every fourth loop. | A small gift on each return, the sign-in shape without the guilt. |
| L5 | Seasons | A free 30-tier track per calendar month (UTC). Season points come from runs, tasks and the Weekly. Tiers pay gold, shards, flame colours and a season title. All 30 tiers are reachable in about 12 to 15 evenings of play. | A fresh goal every month, the main reason Survivor.io players return. |
| L6 | Looks | Flame colours tint the keeper's light and lantern. Chosen in the keeper panel. Purely visual. | Rewards that never touch the power budget, so tracks can keep paying. |
| L7 | Lobby | The menu becomes a lobby: the current stage's art, one Play button for the next stage, and a short row for Keepers, Workshop, Trinkets, Season and More. | Shows all of the above in one screen, as Survivor.io's lobby does, instead of a long list. |

Each phase ships on its own and gets its own gates and Codex review (at most 5 rounds).

### 8d. Status

- L0 shipped as rules generation 9: the base pickup reach is 60 pixels, up from 42, for sparks, coins and the gleaning companion. Survival and Endless use it at once; the Daily switches on 2026-12-28 and the Weekly with 2027-W01. The pacing probe (Night 1, moon 0, every keeper, 3 seeds) shows the same levels and kills per minute for the bot, which already walks to its sparks, while the sparks left on the ground at minute 6 fall from about 200 to about 100. A human who kites gains more than the bot.
- L1 shipped as rules generation 10 for Survival and Endless (`mastery.ts`, `mastery-menu.ts`, `flames.ts`). Every run of at least a minute gives its keeper XP equal to half the score's gold, from 10 to 300; Ledger and coin gold are left out. Level N to N+1 costs 40 + 25N XP, 12,035 in all from level 1 to 30. The bot probe at seed 11 gives score gold of about 270 for a Night 1 win at moon 0, 530 at moon 3 and 1,000 or more at moon 7; 3-minute losses give 16 to 59. So a keeper needs about 40 runs at the cap and 50 to 80 for a typical mix, and all five take months. Every level pays 25 gold and every fifth 100 (5,875 per keeper, 29,375 for all five, the sink for L3). Levels 10, 20 and 30 each add one keeper-only stat: Wren +4% area, Oren +2% crit, Bram +10 max HP, Ivy +0.15 regen, Sable +3% speed, so at most +12% area, +6% crit, +30 HP, +0.45 regen or +9% speed. Levels 5, 15 and 25 open the Rose, Moonlight and Jade flames (shown in L6), and level 30 a gold portrait frame. The menu has a Heroes panel with each keeper's level, XP and next prize, and each keeper's full track. The Daily, the Weekly and Long Shadow (ranked) leave the stat at home, and Long Shadow stays on generation 9. Generation 10 runs save to their own slots, which older pages neither resume nor start over. Mastery XP is stored under its own key, `lantern-night:mastery`, so an older page that rewrites the profile cannot erase it; XP is written only when it changed, and before the profile, then taken back if the profile write fails, so a level's gold and XP land together.
- L2 shipped (`stages.ts`, `stage-map.ts`, `depth.ts`). The Night panel opens with a Stage map: 6 Nights by 11 difficulties, 66 stages, each a tile with its difficulty and its stars, which are the three lanterns already kept (198 in all). A stage's first win readies its chest; the tile then says "Chest" in words and glows, and pressing it opens the chest. Any other open tile starts that stage at its difficulty, straight to the hero list. A chest holds 25 + 10 x Night + 15 x difficulty gold and, from difficulty 3, difficulty - 1 shards: 35 gold for the Meadow at Normal, 235 gold and 9 shards for the Dark Throne at 10, 8,910 gold and 264 shards for all 66. "Open all" claims every ready chest at once, and a run's end names the chest it readied. Stages won before the map have their chests waiting. Saves from before the lanterns recorded no wins at all, so their Meadow wins are inferred once from the difficulty unlock and the Full moon feat, then kept. Shards are banked for L3. Shards, opened chests and those inferred wins live in a third record beside the profile, `lantern-night:depth`, which the later layers extend; the profile is written first, so another tab never sees a chest marked open before its gold, and when storage is full a claim is taken back in full rather than left half-kept. No rules generation was needed: boards key only the Daily and Weekly by generation.
- L3 shipped as rules generation 11 for Survival and Endless (`trinkets.ts`, `loadout.ts`, `trinket-menu.ts`, `stages.ts`). Every trinket gets two starred ranks after its three gold ranks: rank 4 costs 30 shards and 600 gold, rank 5 another 60 shards and 1,200 gold, so all twelve take 1,080 shards and 21,600 gold. A starred rank keeps the rank 3 rule and adds a second, small part, about one workshop rank each and larger at rank 5: Thimble +3/6% might, Bead +10/20 max HP, Map +4/8% luck, Stub +0.2/0.4 regen, Lodestone +10/20% magnet, Bell +2/4% crit, Purse +1/2 rerolls, Ink +5/10% duration, Locket +1/2 armor, Chart +3/6% area, Hook +10/20% crit damage, Sun Pin 3/6% faster fire. Shards now come from stage chests (264 in all) and from Survival bosses at difficulty 3 and up: 1 shard a boss from difficulty 3, 2 from 6, 3 from 9, for up to five bosses a run (the three before dawn and the first two of overtime). The rest of the 1,080 takes about 100 runs at difficulty 6 and up before L5's season track adds a third source. The trinket list and the menu button say "star ready" when a star is affordable. Stars are kept in the depth record beside the profile; a star is taken back in full when storage is full, and a run whose shards cannot be saved still keeps its gold, tasks and XP and says the shards were lost. Long Shadow is ranked, so it plays every trinket at rank 3 at most, and its gear screens say so before a star is bought. The Daily and Weekly still take no gear. Generation 11 runs save to their own slots, so a page on generation 10 never resumes a starred run without its stars.
- L4 shipped (`calendar.ts`, `calendar-menu.ts`). The menu has a Calendar panel with seven lamps. The first run of a minute or more on a UTC day, in any mode, lights the next lamp; the count is days played, so a missed day or month costs nothing and nothing resets. Lamps 1 to 7 pay 40, 60, 80, 100, 120, 150 and 250 gold (800 a loop), and lamp 7 also pays 10 shards. Lamp 7 of every fourth loop opens a flame colour for every hero: Dawn at 28 days played, then Violet, Frost and Gold at 56, 84 and 112; after that a fourth loop pays 20 more shards instead. A year of daily play gives about 41,600 gold and 520 shards, about half the shards for every star. The results name the lamp and add its gold to the run's total. A lamp is stored in the depth record and taken back in full when storage is full, so the next run that day lights it again. A lamp dated later than today (the device clock was turned back) holds the next one until that date has passed, and the panel says so; it updates in place across midnight and when another tab lights a lamp. The end-of-run achievement check no longer reloads the profile, which could drop a run's rewards if another tab saved during the run's end. Flames are shown, not worn, until L6.
- L5 shipped (`season.ts`, `season-menu.ts`, `payouts.ts`). Every UTC calendar month is a free 30-tier season, shown in a Season panel from the menu. A run gives 3 points a minute played (up to 60, doubled in the Weekly), 15 for a win and 15 for each task it finishes; every 80 points is a tier, paid at once, so a season that ends owes nothing and keeps everything. Tiers pay 105 to 245 gold, every fifth tier 8 shards, tier 15 the month's flame for every hero (six flames, Ember to Crimson, repeating each half year; 18 shards instead when it is already open) and tier 30 the month's title plus 15 shards. A month is about 4,200 gold and 55 shards. A steady player (three runs a day) finishes a month in about 16 days; one run a day reaches about tier 18. The lamp, the season and the boss shards are now paid together in `payouts.ts`, taken back together when storage is full, and settled on the same UTC date as the run's tasks. A stored month later than today (the clock was turned back) keeps taking points, and the panel says the device's date is earlier. Rejected review finding: when the profile saves but the depth record does not, the season points of tasks that run finished are lost (the tasks are saved as paid). Keeping them would need a pending credit in the profile; storage is full in that case, and the results say the points were not saved. Also rejected: the menu's Season line does not change while the menu stays open across a month, the same as the Tasks, Daily and Weekly lines.
- L6 shipped (`looks.ts`, `flame-menu.ts`). Each hero wears one of the flames they have opened (mastery levels 5, 15 and 25, the season's tier 15, and the default Ember), chosen on the hero's page. It is only a look: the flame colours the painted lantern on the sprite, the glow around the hero and the warm core of their light, and no flame changes a number. Every hero has their own lantern anchor, mirrored when they turn, and the core is painted with the sprite so it follows the walk bob and the hurt blink. The choice is kept in `depth.worn`; a choice the game does not know (a flame from a newer version) is kept as is and drawn as Ember. When storage is full the old flame stays and the page says so beside the buttons. The page redraws when another tab opens or picks a flame, and the mastery level and rewards above it redraw with it. Rejected review finding: another tab can save between the sync and the save of a pick; that window is one synchronous call, the same rejection as in L2 to L5.
- L7 shipped (`lobby.ts`, `lobby-menu.ts`, `lobby-badges.ts`, `lantern-lobby.css`). The title screen is now a lobby instead of a list of text buttons. A bar across the top shows gold, star shards, this month's season tier and the lamps lit, with a glow when today's lamp is still dark (a lamp held by a corrected clock is said as held, not lit); it falls to two rows when the lobby is narrower than about 19rem. Below it is the chosen Night as a lit stage: its ground, its last boss in the dark and the keeper last played holding the flame they wear, with arrows to the other open Nights and a line saying which win opens the next. One big Play button starts Survival on that Night, or Continue resumes a saved run with a smaller "New run" beside it; a newly opened Night becomes the one shown, so Play leads on after a win. The other modes are tiles (Stage map with a badge for ready chests, Daily, Weekly with this week's edicts, Endless and Long Shadow), and the hero list now names what the mode is and a Night's rule and how much tougher its shadows are (the Weekly's own card names its edicts). A row of places (Heroes, Upgrades, Trinkets, Tasks, Calendar, Season, Leaderboard, More) carries badges: unpaid daily or weekly tasks, today's lamp not yet lit, new trinkets or a star ready. More holds synergies, the bestiary and achievements. Every tile reads out the line the old menu showed under it, with its badge's number, and the Leaderboard tile promises world ranks only when a scores API is set; the Night arrows name the Night they lead to and announce the one picked through a status line mounted when the lobby opens, and every lobby click unlocks audio. The keeper shown is stored under `lantern-night-last-keeper`, set when a run starts or resumes; it is only a look. On short screens the stage art shrinks, buttons and tiles get smaller, and the repeated title, the stars line and the lock line become screen-reader only. Partly rejected review finding (rounds 2, 4 and 5): at 360x640 and 320x568 the lower places still need a short scroll. The game sits under the site header, the old menu scrolled too, and the fullscreen button gives the room back.
- Hall of Keepers shipped (`hall.ts`, `renown.ts`, `lantern-hall.css`), replacing the score-table leaderboard. The Leaderboard place in the lobby is now the Hall. The player's card sits on top: the keeper last played, a Renown title (Wick, Candle and up) with what the next one needs, and the stars, mastery levels, feats and lamps it is made of. Every board shows the top three on a podium with gold in the middle, medals and the keeper each played; the rows below name the keeper, how long the run lasted and a Dawn or Clear badge, with the score small beside it, and a player outside the top 20 still sees their rank. Tabs: Renown, Nights (with a Night picker), Daily, Weekly, Endless and Long Shadow, where a clear says the run lasted all three minutes; older device scores that wrote "dawn" keep their badge. Renown is a new lifetime board on the scores Worker (board id `renown`, redeployed 2026-12-16; on that board an equal score also updates the detail, so a change of keeper shows, without moving the tie-break time). Posting to it has its own opt-in on the Renown tab, separate from run-score posting, and says that unticking stops the updates while the last entry stays. Once joined, Renown posts when a run ends, when the nickname changes on the results screen and on lobby visits (to retry a failed post); an identical post in flight is reused, a queued post rechecks consent before it leaves, a failed join shows a retry, and an opt-out made in another tab or one this device could not store still holds. An open Hall refreshes the board a score lands on without moving keyboard focus, ignores slow older answers, and turns Daily and Weekly over at midnight UTC, also when the page comes back into view. The scrolling page boards under the game stay plain score tables.
- Owner fixes and hero select shipped (`hero-pick.ts`, `lantern-pick.css`, `name-edit.ts`, `input-mode.ts`, `last-keeper.ts`). Owner, 2026-12-16: "the modal on anything havethe back button at the bottom so i have to scroll down to close it, make the close as x button on top right corner". Every panel whose actions include Back (or "Back to ...") now shows that action as a round X pinned at the top right, which stays in view while the panel scrolls; Escape presses it. The Lantern calendar lays its seven lamps on a fixed four-column grid with the seventh lamp two columns wide, so labels no longer squash into eight thin columns. On a phone, the first button of a list no longer looks selected after a tap: the focus ring is hidden while the last input was a pointer (it returns on the first key press), and every hover style in the game sheets sits behind `@media (hover: hover)`, so a touch no longer leaves a sticky hover. The Hall card has a Change button beside the nickname, which saves through the same nickname store the score boards use; scores already posted keep the old name. Hero select (gap 7b) is now one large card for the chosen hero, with the portrait, title, mastery level and bar, the starting weapon and skill with their icons, and the hero's perk, with the full rules behind a Details toggle. A row of five portrait chips under it picks the hero (arrow keys walk it), and one Play as <name> button starts the run. Five Codex review rounds followed. Fixed: Deepwell's inventory key, the picked hero kept across Trinkets, Companion and the difficulty list, roving focus and initial focus on the portraits, Escape in the nickname form and after a click on panel text, input-method Escape, auto-post labels that follow a rename, calendar reflow at large text, the nickname status region, focus rings kept on text fields, the Merge Isle score offer above the perks, and nickname wording that matches how boards rename. Not changed: the floating close button can sit over a tile in a scrolled list; a header band would add height to every panel and clash with the skins' gradient backgrounds.
- Rules generation 12 shipped for Survival (Dusk) and Endless (`enemies.ts`, `spawn.ts`, `content.ts`, `combat.ts`). It answers gap 7b's thin first minutes. On Survival the spawn rate starts 60% higher and the crowd cap 40 higher; both boosts fade to nothing by minute 5, so the 5:00 boss and everything after it are unchanged. At 0:40 a ring of 22 wisps closes in with the call "The dark closes in!", the first packed crowd of the run. The XP for each level up to 15 is cheaper, from 70% of the old cost at level 1 back to 100% at level 15, with at least 3 XP a level. Every elite on Survival and Endless now drops a magnet beside its chest, so gems left behind while kiting come back (with the larger base reach from generation 9). The pacing probe (`tests/lantern-early-pace.ts`, Night 1, moon 0, every keeper, 4 seeds) moves level 10.2 and 425 kills at 3:00 on generation 11 to level 13.1 and 606 kills on generation 12, with no death before 5:00. The balance bot over 20-minute Nights 1 to 3 shows no harder run: 58 of 60 wins at moon 0 against 57 of 60 on generation 11, and 28 of 30 at moon 3 against 27 of 30. The Daily, the Weekly and Long Shadow keep their own generations. Generation 12 runs save to their own slots, so an older page never resumes one with the old pacing. The chest reveal was checked on the OnePlus 7 Pro: it ran at 59 frames a second (17.0 ms a frame, p95 16.8 ms), the reel cycled and the five cards landed between 0.6 and 2.0 seconds, then the evolution card. The landing is timed by the clock, not by frames, so a slow phone lands at the same time. The earlier static screenshots were taken after the cards had landed. Three Codex review rounds followed. Fixed: an elite's magnet no longer lands on its chest when a flyer dies beyond the bridge rail or the court wall (it tries the other sides), and the opening wisp ring stays whole for a keeper in a court corner, because wisps fly over the walls (the older Surrounded ring is unchanged).
- Inventory rework shipped (`inventory.ts`, `lantern-inv.css`). Owner, 2026-12-16: "rework inventory it just text". The pause inventory was a list of lines; it is now a panel of icon tiles. On top sit the keeper's portrait, level, kills, chests and an HP bar, then the hero skill as a card. Weapons and charms each fill a five-slot grid with level badges, level pips, a "+N" badge for limit breaks and dashed empty slots; a fused constellation pair sits in one dashed frame two columns wide, as in the HUD, and the row wraps instead of squeezing. Bonds show both weapon icons with an Awake or Asleep tag, relics have their own tiles, and the run's stats sit in a two-column table. Tapping a tile shows its name and rules in a detail card held at the bottom of the panel. Each weapon says what it needs to evolve and stops promising it when it cannot happen this run: its charm is banished or every charm slot is full, Long Shadow has no draft or chest left, or a below-max weapon has fewer than two chests left after the last draft (a chest checks evolution before it adds ranks). Long Shadow shows Moth Lure as capped at one rank. Tile names keep whole words at 320 pixels and grow with browser zoom. Also owner, 2026-12-16: "in mobile the first item in any selection still auto highlight". The level-up offers, the constellation fuse, the relic offer and Deepwell's hero, perk and relic lists no longer mark their first button as the primary one, so nothing looks chosen before a tap. Banishing's Cancel stays primary. Five Codex review rounds followed; every finding was fixed except three about the temporary screenshot script, which is not committed.
- Rules generation 13 shipped: tougher shadows and a Moon Cross that fits the screen (`enemies.ts`, `spawn.ts`, `omens.ts`, `arsenal.ts`, `arsenal-draw.ts`, `weekly.ts`, saves in `save-g13`). Owner, 2026-12-16: "do rebalance too i kind of one shot everything or is it intended like this in the first dew stages?" Partly intended: the first minutes are meant to feel strong, so this tones it down rather than removing it. Non-boss shadows, treasure moths included, now have 40% more health at 0:00, fading to a lasting 25% by minute 6; bosses are unchanged. On Night 1 with no workshop, the share of shadows killed by a single hit fell from about 64% to about 52%. A first try at 40% rising to 80% cut it to 40% but cost Sable half her Night 3 wins, with deaths as early as 1:24, so it was rolled back. Across every keeper, Nights 1 to 3, moons 0 and 3, four seeds each, the tuned rules win 58 of 72 runs against 60 of 72 on generation 12. Also owner, 2026-12-16: "work on the mooncross with big radius and short cd it takes the whole screen". Past 220 units of reach, extra Area adds only a quarter as much beam length, and Mirror Seal beams use the same reach. A beam never lasts past the next volley, so volleys no longer stack into a white screen. Damage per volley now grows smoothly with the beam's life, so a cooldown upgrade can never lower damage per second. Lighter blending dims the soft bands when many beams are up. On screen a beam is drawn only up to just short of the edge, so a big cross on a 360-pixel phone still shows its tips; it still burns its full length. Moonbeam level-up cards say when a cap takes part of a Length or Duration gain, and the Moon Cross text says a short cooldown can even end its beams sooner. Five Codex review rounds followed; every finding was fixed.

## 9. Sources

- Google Play listing: https://play.google.com/store/apps/details?id=com.dxx.firenow
- App Store listing: https://apps.apple.com/us/app/survivor-io/id1528941310
- Fan wiki, chapters: https://survivorio.fandom.com/wiki/Chapters
- Fan wiki, Ender's Echo: https://survivorio.fandom.com/wiki/Ender's_Echo
- AppGamer, Ender's Echo: https://www.appgamer.com/survivorio/enders-echo
- AppGamer, Trials: https://www.appgamer.com/survivorio/trials
- AppGamer, evolution skills: https://www.appgamer.com/survivorio/evolution-skills
- BlueStacks, skills evolution guide: https://www.bluestacks.com/blog/game-guides/survivor-io/sio-skills-evolution-guide-en.html
- Pocket Gamer, guide: https://www.pocketgamer.com/survivor-io/guide/
- Pocket Gamer, Mega Challenge: https://www.pocketgamer.com/survivor-io/mega-challenge-guide/
- MrGuider, skills guide (July 2026): https://www.mrguider.org/articles/survivor-io-skills-guide/
- mturbogamer, pets guide: https://mturbogamer.com/2026/07/survivor-io-pet-tier-list/
- mturbogamer, Operation Retreat: https://mturbogamer.com/2026/08/survivor-io-op-retreat-guide/
- One Chilled Gamer, beginner guide: https://onechilledgamer.com/survivor-io-guide-and-tips-for-beginners/
- Gamigion, game breakdown: https://www.gamigion.com/survivor-io-by-habby-game-breakdown/
- Gamigion, monetization: https://www.gamigion.com/survivor-io-the-progressive-monetization-masterclass/
- Fan wiki, Survivor Pass: https://survivorio.fandom.com/wiki/Survivor_Pass
- garrytools, survivor pages: https://garrytools.com/guide/survivors/tsukuyomi
