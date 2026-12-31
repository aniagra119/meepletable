import React, { useState } from 'react';
import { BookOpen, ChevronDown, ChevronUp, Lightbulb, Sparkles, Trophy } from 'lucide-react';

interface TurnCoachProps {
  isYourTurn: boolean;
  headline: string;
  instruction: string;
  hint?: string;
  hintsEnabled: boolean;
  onOpenRules?: () => void;
}

export function TurnCoach({
  isYourTurn,
  headline,
  instruction,
  hint,
  hintsEnabled,
  onOpenRules,
}: TurnCoachProps) {
  const [collapsed, setCollapsed] = useState(false);

  return (
    <div
      className={`rounded-2xl border backdrop-blur-md px-3.5 py-2.5 transition shadow-lg ${
        isYourTurn
          ? 'bg-[#141519]/92 border-[#d4b982]/45'
          : 'bg-[#141519]/85 border-white/[0.08]'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                isYourTurn ? 'bg-emerald-400' : 'bg-zinc-500'
              }`}
            />
            <span
              className={`text-xs sm:text-sm font-semibold tracking-tight ${
                isYourTurn ? 'text-[#f2ede2]' : 'text-zinc-300'
              }`}
            >
              {headline}
            </span>
          </div>
          {!collapsed && (
            <p className="text-xs text-zinc-300/95 mt-1 leading-relaxed">{instruction}</p>
          )}
          {!collapsed && hintsEnabled && hint && (
            <div className="mt-2 flex items-start gap-1.5 text-[11px] text-zinc-300 bg-white/[0.04] border border-white/[0.09] rounded-xl px-2.5 py-1.5">
              <Lightbulb className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#d4b982]" />
              <span>{hint}</span>
            </div>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {onOpenRules && (
            <button
              type="button"
              onClick={onOpenRules}
              className="h-7 px-2.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.10] border border-white/[0.10] text-[11px] font-medium text-zinc-200 flex items-center gap-1 cursor-pointer transition"
            >
              <BookOpen className="w-3 h-3 text-zinc-400" />
              <span className="hidden sm:inline">Rules</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="w-7 h-7 rounded-lg bg-white/[0.05] hover:bg-white/[0.10] border border-white/[0.08] flex items-center justify-center text-zinc-400 hover:text-zinc-100 cursor-pointer transition"
            aria-label={collapsed ? 'Expand hint' : 'Collapse hint'}
          >
            {collapsed ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>
    </div>
  );
}

export interface RichGuide {
  howToPlay: string[];
  iconsAndScoring: Array<{ badge: string; text: string }>;
  tips: string[];
}

export const RICH_GAME_GUIDES: Record<string, RichGuide> = {
  'century-spice-road': {
    howToPlay: [
      'On your turn choose 1 of 4 actions: Play a Merchant card, Acquire a Merchant card from the market, Claim a Point card, or Rest (reclaim all played cards).',
      'To acquire a Merchant card at slot index N (0 = leftmost free slot), place 1 spice cube of your choice on each card to its left. You keep any spice cubes sitting on the card you acquire.',
      'Your caravan holds at most 10 spice cubes at the end of your turn.',
      'Endgame triggers when someone claims 5 Point cards (6 in 2–3p). Everyone finishes the round equally.',
    ],
    iconsAndScoring: [
      { badge: 'Turmeric → Saffron → Cardamom → Cinnamon', text: 'Each upgrade step bumps 1 spice cube up one tier (Yellow → Red → Green → Brown).' },
      { badge: 'Gold (3 VP) & Silver (1 VP) Coins', text: 'Claiming the leftmost Point card earns a Gold coin (+3 VP); second slot earns Silver (+1 VP).' },
      { badge: 'Caravan Bonus', text: 'Every non-yellow spice left in your caravan at game end scores +1 VP.' },
    ],
    tips: [
      'Upgrade cards compound fast—look for a 3-step Upgrade or a good Yellow-to-Green trade early.',
      'Check if another player is 1 card away from triggering endgame before spending a turn resting.',
    ],
  },
  splendor: {
    howToPlay: [
      'Choose 1 action per turn: Take 3 different gems, Take 2 same gems (requires ≥4 left in that pile), Reserve 1 card (+1 Gold wild token, max 3 reserved), or Buy 1 card from the market or your reserved hand.',
      'Every purchased card adds a permanent gem discount of its color toward future cards.',
      'End your turn with at most 10 tokens total (return any excess immediately).',
      'When someone hits 15 VP (12 VP Quick), finish the current round equally. Tiebreaker: fewest purchased development cards.',
    ],
    iconsAndScoring: [
      { badge: '5 Gem Colors + Gold (Wild)', text: 'Diamond (White), Sapphire (Blue), Emerald (Green), Ruby (Red), Onyx (Black), plus Gold wilds.' },
      { badge: 'Nobles (+3 VP)', text: 'Meet a Noble’s permanent card-bonus requirement at turn end to receive an automatic visit (max 1 per turn).' },
      { badge: 'Blind Reserve', text: 'Tap a deck stack (T1/T2/T3) to secretly reserve its top card from opponents.' },
    ],
    tips: [
      'Buy low-cost Tier 1 engines early so Tier 2 and Tier 3 cards become affordable fast.',
      'Reserve a high-VP card an opponent is eyeing to deny it and grab a flexible Gold token.',
    ],
  },
  'flip-7': {
    howToPlay: [
      'The 94-card deck is weighted by number: one 0, one 1, two 2s … twelve 12s, plus 9 Actions and 6 Modifiers.',
      'On your turn choose HIT (flip a card) or STAY (bank your row safely for the round).',
      'A duplicate number busts you for 0 pts unless you burn a Second Chance shield!',
      'Collect 7 unique number cards to hit FLIP 7 (+15 bonus, ends the round instantly). First to 200 pts wins.',
    ],
    iconsAndScoring: [
      { badge: 'Freeze / Flip Three / Second Chance', text: 'Freeze locks an active player immediately; Flip Three forces 3 draws; Second Chance blocks 1 bust.' },
      { badge: '×2 & Flat Modifiers (+2..+10)', text: '×2 multiplies ONLY your number card sum (not flat modifiers or the +15 bonus).' },
    ],
    tips: [
      'Always HIT while holding a Second Chance shield—it protects your next duplicate!',
      'Watch the live bust-risk badge before pushing past 40 points in a round.',
    ],
  },
  'flip-7-vengeance': {
    howToPlay: [
      'Expanded 108-card deck (0–13) with aggressive red negative modifiers and take-that actions.',
      'BIG RULE: Stayed players are STILL VALID TARGETS until the round ends!',
      'Draw red penalties (÷2, -2..-10) or actions (Flip Four, Just One More, Steal, Swap, Discard) and aim them at any non-busted player.',
      'First to 200 points wins!',
    ],
    iconsAndScoring: [
      { badge: '0 Curse', text: 'Zero forces you to keep hitting and zeros your number sum unless you complete Flip 7.' },
      { badge: 'Unlucky 7 & Lucky 13', text: 'Unlucky 7 wipes your row without busting; Lucky 13 lets you safely hold TWO 13s (3rd busts!).' },
      { badge: '÷2 & Minus Penalties', text: '÷2 halves your number sum (rounding down) BEFORE flat penalties are subtracted (min 0).' },
    ],
    tips: [
      'Use Discard or Swap to dump your 0 Curse onto a rival or steal a safe high card.',
      'Don’t assume staying early makes you safe—save big pushes for when red penalties are already out.',
    ],
  },
  wingspan: {
    howToPlay: [
      'Opening Draft: Pick birds + food totaling 5, plus 1 Bonus Card.',
      'Each of the 4 rounds gives fewer turns (8, 7, 6, 5 cubes). Spend 1 cube to Play a Bird OR Activate a Habitat.',
      'Activating a Habitat triggers its column yield (Gain Food in Forest, Lay Eggs in Grassland, Draw Cards in Wetland), then runs every brown bird power in that row from right to left.',
    ],
    iconsAndScoring: [
      { badge: '5 Food Types + 2-for-1 Wild', text: 'You can substitute ANY 2 food tokens for 1 missing specific food when playing a bird.' },
      { badge: 'White / Brown / Pink Powers', text: 'White triggers once when played; Brown runs every time you activate its habitat; Pink triggers once between turns when an opponent acts.' },
      { badge: 'Final Score', text: 'Bird VP + Bonus Card VP + Round Goal rankings + 1 pt per Egg, Cached Food, and Tucked Card.' },
    ],
    tips: [
      'Build a strong Wetland or Grassland engine early so later rounds generate massive eggs or tucked cards.',
      'Watch the active Round Goal—tie-splitting still awards solid points in Rounds 1–2.',
    ],
  },
  decrypto: {
    howToPlay: [
      'Each team shares 4 secret Keywords (#1–#4). Only teammates can see your own 4 words.',
      'Encryptor phase: Each team’s Encryptor sees a secret 3-digit code and writes 3 clues pointing to those keywords in order.',
      'Guess phase: Your teammates Decrypt your own code. Starting Round 2, opponents try to Intercept it using your clue history.',
    ],
    iconsAndScoring: [
      { badge: '2 Interceptions (White Token)', text: 'Crack the opponent’s 3-digit code twice to win immediately!' },
      { badge: '2 Miscommunications (Black Token)', text: 'Fail to decrypt your own team’s code twice and you lose immediately.' },
      { badge: 'Team Chat', text: 'Switch to the Team tab in Chat to discuss clues privately with your teammates.' },
    ],
    tips: [
      'Think sideways! Obvious clues help your teammates on Round 1, but give opponents easy patterns by Round 3.',
      'Use the 4-Column Clue Sheet to spot which clues have appeared under each keyword number.',
    ],
  },
  faraway: {
    howToPlay: [
      'Over 8 rounds, simultaneously play 1 Region card from your hand of 3 to the right end of your journey.',
      'Resolve in ascending order of Duration number (lowest drafts first from the center market, skipped on the final round).',
      'Round 1 never awards a Sanctuary (there is no previous card to beat). Starting Round 2, playing a higher Duration than your previous card draws 1 + visible Clue icons in Sanctuaries and you keep 1.',
    ],
    iconsAndScoring: [
      { badge: 'Reverse Scoring (8 → 1)', text: 'At game end, flip all Regions face-down and score RIGHT TO LEFT. Each card only sees itself, cards to its right, and ALL your Sanctuaries!' },
      { badge: '3 Wonders: Stone, Chimera, Thistle', text: 'Used to satisfy "Needs:" prerequisites on Region cards and to score Wonder quests. Match the icons in the Symbol Key.' },
      { badge: '4 Biomes: Red, Green, Blue, Yellow', text: 'Each Region (and most Sanctuaries) belongs to Red (Volcanic), Green (Forest), Blue (River), or Yellow (Dunes).' },
      { badge: 'Day (Sun), Night (Moon) & Clue Icons', text: 'Every Region is either Day (Sun, warm seal) or Night (Moon, midnight seal). Night icons score on Night quests; each Clue lets you draw +1 extra Sanctuary choice whenever a Sanctuary triggers (Rd 2–8).' },
    ],
    tips: [
      'Play high-scoring quests with steep prerequisites EARLY (left side) so cards played later (right side) fulfill them!',
      'Keep at least one low-duration card handy for a late round when you want first pick in the market.',
    ],
  },
  'classic-art': {
    howToPlay: [
      'Each season reveals 2 starter cards face-up into the Gallery and deals 11 cards (2–3p), 9 (4p), or 7 (5p). In 2p, 10 cards form a facedown House deck (1 card revealed every turn, last 2 on the final round). Leftover cards stay hidden out of play.',
      'Opening High-Risk Wager (clockwise): optionally place 1 Prediction token (2×) or Double Down with 2 tokens (3×) alongside your High-Risk token on any unoccupied slot — or skip.',
      'Regular turns (clockwise): hang 2 artworks from your hand (+1 House card in 2p) and optionally place 1 Prediction token (1×) or Double Down with 2 tokens (2×, once per season) on an open slot.',
      'Final Round (3 cards left): simultaneously hide 1 card facedown and reveal your last 2 artworks (+2 House cards in 2p). Betting is closed.',
    ],
    iconsAndScoring: [
      { badge: '5 Exhibitions · 65 Cards (11 + 2)', text: 'Each of the 5 Exhibitions has 11 Artwork (+1) cards and 2 Art on Loan (−1) cards. Each Art on Loan cancels one Artwork in that Exhibition (minimum net 0).' },
      { badge: 'Rarity Show (1−..4−) & Grand Exhibition (5+..8+)', text: 'Cumulative thresholds! 1−/8+ pay 5 Prestige, 2−/7+ pay 3, 3−/6+ pay 2, and 4−/5+ pay 1. Winning 1−..4− requires net ≤ your slot; 5+..8+ requires net ≥ your slot.' },
      { badge: '5 Category Prestige Tracks (0–10, 5+ Counts!)', text: 'Official Rules: winning bets advance that Category track up to 10. Game ends after a season where EVERY Category has at least 1 curator at 5+! Only tracks at 5–10 count toward your final score (1–4 count as 0).' },
      { badge: '6 Prediction Tokens & Recovery', text: 'Winning bets return your token(s); missed bets forfeit them; High-Risk always returns. Finish a season with ≤1 token left and you recover all 6!' },
    ],
    tips: [
      'Hold −1 Art on Loan cards until late in the season to swing a rival’s High-Risk or Double Down bet.',
      'Push your 1–4 tracks past 5 before the fifth Category qualifies — stuck 4s score 0 at game end!',
    ],
  },
  'skull-king': {
    howToPlay: [
      'Each round deals 1 card in Round 1 up to 10 in Round 10. Everyone simultaneously submits a secret bid of tricks to win.',
      'Follow the led suit if able. Jolly Roger (Black) is trump. Special cards can be played anytime.',
      'When playing Tigress, choose whether she acts as a Pirate or an Escape.',
    ],
    iconsAndScoring: [
      { badge: 'Mermaid > Skull King > Pirate > Trump', text: 'Mermaid beats Skull King (+40); Skull King beats Pirates (+30 each); Pirate beats Mermaids (+20 each).' },
      { badge: '14s Bonus', text: 'Capturing a colored 14 adds +10; Black 14 adds +20 — ONLY awarded if you hit your bid exact!' },
      { badge: 'Bid Scoring', text: 'Exact bid >0: 20×bid + bonus. Exact 0: +10×round. Miss: −10 per trick off (or −10×round on 0 bid).' },
    ],
    tips: [
      'Never chase bonus captures if winning an extra trick will bust your exact bid!',
      'Bidding 0 in later rounds is risky—dump high off-suit cards early when others lead strong suits.',
    ],
  },
  jungo: {
    howToPlay: [
      'CRITICAL RULE: You may NEVER sort or reorder the cards in your hand.',
      'On your turn, either play a contiguous group of matching cards that beats the table OR draw 1 card.',
      'When you beat the table combo, choose to discard those beaten cards or slot them anywhere into your hand.',
      'When drawing, discard the card, insert it anywhere in your hand, or shout JUNGO! to immediately play a beating combo with it.',
    ],
    iconsAndScoring: [
      { badge: 'Beating the Table', text: 'Play MORE cards (e.g., three 1s beat two 8s), OR the SAME count with a HIGHER value (e.g., two 6s beat two 4s).' },
      { badge: 'Dual Cards (1/2..7/8)', text: 'Can count as either printed value when played alone or with adjacent matching cards.' },
      { badge: 'Free Lead', text: 'If everyone passes back to the combo owner, the table clears for a fresh lead.' },
    ],
    tips: [
      'Shed singletons separating two matching cards so those cards become adjacent!',
      'Only take beaten cards into your hand if slotting them creates a huge 3- or 4-of-a-kind bomb.',
    ],
  },
  dixit: {
    howToPlay: [
      'Each player holds 6 cards (7 cards in a 3-player game). The Storyteller picks 1 card and gives a poetic clue (word, phrase, lyric, or sound).',
      'All other players secretly submit 1 decoy card matching the clue (2 decoys each in a 3-player game).',
      'Everyone except the Storyteller votes for which card is the Storyteller’s (you cannot vote for your own).',
      'After scoring, players refill back to 6 cards (7 in 3p). If the draw pile runs low, the discard pile reshuffles automatically.',
    ],
    iconsAndScoring: [
      { badge: 'Some Guess Right', text: 'Storyteller scores +3, and every player who guessed right scores +3!' },
      { badge: 'All or None Right', text: 'Too obvious or too obscure! Storyteller scores 0, everyone else scores +2.' },
      { badge: 'Uncapped Decoy Bonus', text: 'Each non-storyteller gains +1 bonus point per vote their decoy receives (uncapped, including when nobody guesses the Storyteller).' },
      { badge: 'Endgame (30 Points / 20 Quick)', text: 'First player to reach or exceed the target score at the end of a round wins.' },
    ],
    tips: [
      'Aim for a clue that half the table gets—reference an inside joke, mood, or metaphor.',
      'Tap any card in Dixit to inspect its art full-screen before locking your vote.',
    ],
  },
};

export function RichRulesBody({
  gameId,
  fallbackSummary,
}: {
  gameId: string;
  fallbackSummary: string[];
}) {
  const [tab, setTab] = useState<'play' | 'icons' | 'tips'>('play');
  const guide = RICH_GAME_GUIDES[gameId];

  if (!guide) {
    return (
      <ul className="space-y-2 text-sm text-zinc-300 list-disc pl-5">
        {fallbackSummary.map((line, i) => (
          <li key={i}>{line}</li>
        ))}
      </ul>
    );
  }

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-3 gap-1 bg-black/35 p-1 rounded-xl border border-white/[0.08]">
        <button
          type="button"
          onClick={() => setTab('play')}
          className={`h-9 rounded-lg text-xs font-semibold flex items-center justify-center gap-1 transition cursor-pointer ${
            tab === 'play' ? 'bg-[#f2ede2] text-[#121316]' : 'text-zinc-400 hover:text-zinc-100'
          }`}
        >
          <BookOpen className="w-3.5 h-3.5" /> How to Play
        </button>
        <button
          type="button"
          onClick={() => setTab('icons')}
          className={`h-9 rounded-lg text-xs font-semibold flex items-center justify-center gap-1 transition cursor-pointer ${
            tab === 'icons' ? 'bg-[#f2ede2] text-[#121316]' : 'text-zinc-400 hover:text-zinc-100'
          }`}
        >
          <Trophy className="w-3.5 h-3.5" /> Icons & Score
        </button>
        <button
          type="button"
          onClick={() => setTab('tips')}
          className={`h-9 rounded-lg text-xs font-semibold flex items-center justify-center gap-1 transition cursor-pointer ${
            tab === 'tips' ? 'bg-[#f2ede2] text-[#121316]' : 'text-zinc-400 hover:text-zinc-100'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5" /> Pro Tips
        </button>
      </div>

      {tab === 'play' && (
        <ol className="space-y-2.5 text-sm text-zinc-200 list-decimal pl-5 leading-relaxed">
          {guide.howToPlay.map((step, i) => (
            <li key={i}>{step}</li>
          ))}
        </ol>
      )}

      {tab === 'icons' && (
        <div className="space-y-2">
          {guide.iconsAndScoring.map((item, i) => (
            <div
              key={i}
              className="rounded-xl bg-black/30 border border-white/[0.08] p-3 space-y-1"
            >
              <div className="text-xs font-semibold text-[#d4b982]">{item.badge}</div>
              <div className="text-xs text-zinc-300 leading-relaxed">{item.text}</div>
            </div>
          ))}
        </div>
      )}

      {tab === 'tips' && (
        <ul className="space-y-2 text-sm text-zinc-300 list-disc pl-5 leading-relaxed">
          {guide.tips.map((tip, i) => (
            <li key={i}>{tip}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
