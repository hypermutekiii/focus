/* ==========================================================================
   Focus Timer – app.js
   Plain vanilla JavaScript: no build step, no modules. It works when
   index.html is opened straight from disk (file://).

   Sections:
     1. Constants & defaults
     2. Small helpers
     3. Settings (localStorage)
     4. Sound (Web Audio chime, no audio files needed)
     5. Desktop notifications
     6. Timer styles (renderer registry: TIMER_STYLES)
     6b. Clock & timer fonts (font registry: TIMER_FONTS)
     6c. Garden (tree growth, original SVGs, backup/restore)
     7. Timer engine
     8. Rendering
     9. IndexedDB storage for your own background images
    10. Background manager (gallery + crossfade)
    11. Panels, settings form, keyboard, drag & drop
    12. Init
   ========================================================================== */
(function () {
  'use strict';

  /* ------------------------------------------------------------------------
     1. CONSTANTS & DEFAULTS
     ------------------------------------------------------------------------ */

  /** Configuration for the Focus Garden feature — tweak freely here. */
  const GARDEN_CONFIG = {
    minutesPerStage: 180,
    stages: ['seed', 'sprout', 'sapling', 'young', 'full'],
    defaultSpecies: 'oak',
    stageLabels: {
      seed: 'Seed',
      sprout: 'Sprout',
      sapling: 'Sapling',
      young: 'Young Tree',
      full: 'Full Tree'
    }
  };

  /**
   * Multi-species inline SVG tree registry (5 growth stages per species).
   * Add a new tree species later by adding one entry with seed..full SVGs.
   */
  const TREE_SPECIES = {
    oak: {
      label: 'Oak',
      stages: {
        seed: '<svg viewBox="0 0 80 80" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
          '<ellipse cx="40" cy="63" rx="22" ry="6" fill="#5c4033"/>' +
          '<path d="M18 63c3-6 11-10 22-10s19 4 22 10H18z" fill="#704e3d"/>' +
          '<g class="tree-sway">' +
          '<path d="M40 35c5.5 0 9.5 4.8 9.5 11.2 0 5.6-4.2 9.8-9.5 9.8s-9.5-4.2-9.5-9.8C30.5 39.8 34.5 35 40 35z" fill="#a47148"/>' +
          '<path d="M31 41c2.5-3.2 5.6-4.5 9-4.5s6.5 1.3 9 4.5c-2.8 1.4-5.7 2-9 2s-6.2-.6-9-2z" fill="#7f5539"/>' +
          '<path d="M40 35.5c0-3.2 1.8-6 4.5-7.5-.3 3.2-1.7 5.5-4.5 7.5z" fill="#95d5b2"/>' +
          '<circle cx="37" cy="46" r="1.8" fill="#ddb892" opacity="0.7"/>' +
          '</g></svg>',
        sprout: '<svg viewBox="0 0 80 80" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
          '<ellipse cx="40" cy="64" rx="22" ry="6" fill="#5c4033"/>' +
          '<path d="M20 64c4-5 10-8 20-8s16 3 20 8H20z" fill="#704e3d"/>' +
          '<g class="tree-sway">' +
          '<path d="M40 60c0-10-.5-17 0-24" stroke="#74c69d" stroke-width="4" stroke-linecap="round"/>' +
          '<path d="M40 43c-8-1-14-6-14-12 7 0 13 4 14 12z" fill="#95d5b2"/>' +
          '<path d="M40 40c8-2 15-7 15-14-8 0-14 5-15 14z" fill="#52b788"/>' +
          '<path d="M40 43c-4-3-8-6-10-9" stroke="#d8f3dc" stroke-width="1.3" stroke-linecap="round" opacity="0.75"/>' +
          '<path d="M40 40c4-4 8-7 11-10" stroke="#b7e4c7" stroke-width="1.3" stroke-linecap="round" opacity="0.7"/>' +
          '</g></svg>',
        sapling: '<svg viewBox="0 0 80 80" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
          '<ellipse cx="40" cy="66" rx="23" ry="5.5" fill="#4f372b"/>' +
          '<g class="tree-sway">' +
          '<path d="M40 64V34" stroke="#8d6e63" stroke-width="4.5" stroke-linecap="round"/>' +
          '<path d="M40 48l-9-8M40 43l9-8" stroke="#8d6e63" stroke-width="3" stroke-linecap="round"/>' +
          '<circle cx="29" cy="36" r="10" fill="#74c69d"/>' +
          '<circle cx="51" cy="34" r="10" fill="#52b788"/>' +
          '<circle cx="40" cy="24" r="12" fill="#95d5b2"/>' +
          '<circle cx="37" cy="21" r="4" fill="#d8f3dc" opacity="0.4"/>' +
          '</g></svg>',
        young: '<svg viewBox="0 0 80 80" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
          '<ellipse cx="40" cy="68" rx="24" ry="5.5" fill="#4f372b"/>' +
          '<g class="tree-sway">' +
          '<path d="M36 66c1.2-9 1.5-19 1.5-28h5c0 9 .3 19 1.5 28h-8z" fill="#7f5539"/>' +
          '<path d="M38 47l-9-9M42 44l9-9" stroke="#7f5539" stroke-width="3.5" stroke-linecap="round"/>' +
          '<circle cx="27" cy="34" r="13" fill="#52b788"/>' +
          '<circle cx="53" cy="34" r="13" fill="#40916c"/>' +
          '<circle cx="40" cy="24" r="15" fill="#74c69d"/>' +
          '<circle cx="34" cy="20" r="6.5" fill="#b7e4c7" opacity="0.5"/>' +
          '<circle cx="47" cy="28" r="2.2" fill="#f4e285" opacity="0.85"/>' +
          '</g></svg>',
        full: '<svg viewBox="0 0 80 80" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
          '<ellipse cx="40" cy="70" rx="26" ry="5.5" fill="#3e5c45"/>' +
          '<g class="tree-sway">' +
          '<path d="M34 69c2.2-10 2.5-20 2.5-30h7c0 10 .3 20 2.5 30h-12z" fill="#7f5539"/>' +
          '<path d="M38 45c-5-4-10-8-14-11M42 43c5-4 10-7 14-10" stroke="#7f5539" stroke-width="4" stroke-linecap="round"/>' +
          '<circle cx="23" cy="35" r="14" fill="#40916c"/>' +
          '<circle cx="57" cy="35" r="14" fill="#40916c"/>' +
          '<circle cx="32" cy="25" r="15" fill="#52b788"/>' +
          '<circle cx="49" cy="25" r="14.5" fill="#52b788"/>' +
          '<circle cx="40" cy="21" r="16" fill="#74c69d"/>' +
          '<circle cx="36" cy="16" r="7" fill="#b7e4c7" opacity="0.5"/>' +
          '<circle cx="26" cy="33" r="2.4" fill="#f4e285"/>' +
          '<circle cx="47" cy="18" r="2.2" fill="#f4e285"/>' +
          '<circle cx="54" cy="36" r="2.4" fill="#f4e285"/>' +
          '</g></svg>'
      }
    },

    pine: {
      label: 'Pine',
      stages: {
        seed: '<svg viewBox="0 0 80 80" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
          '<ellipse cx="40" cy="63" rx="22" ry="6" fill="#5c4033"/>' +
          '<path d="M18 63c3-6 11-10 22-10s19 4 22 10H18z" fill="#704e3d"/>' +
          '<g class="tree-sway">' +
          '<ellipse cx="40" cy="46" rx="8.5" ry="11" fill="#8d5e3c"/>' +
          '<path d="M33 43l7 4 7-4M32 49l8 4 8-4M34 38l6 3 6-3" stroke="#6c4427" stroke-width="1.8" stroke-linecap="round"/>' +
          '<path d="M40 35l-2.5-6M40 35v-7.5M40 35l2.5-6" stroke="#74c69d" stroke-width="2" stroke-linecap="round"/>' +
          '</g></svg>',
        sprout: '<svg viewBox="0 0 80 80" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
          '<ellipse cx="40" cy="64" rx="22" ry="6" fill="#5c4033"/>' +
          '<path d="M20 64c4-5 10-8 20-8s16 3 20 8H20z" fill="#704e3d"/>' +
          '<g class="tree-sway">' +
          '<path d="M40 60V36" stroke="#8d6e63" stroke-width="3.5" stroke-linecap="round"/>' +
          '<path d="M40 42L27 29M40 40L32 25M40 38V21M40 40l8-15M40 42l13-13" stroke="#52b788" stroke-width="3.2" stroke-linecap="round"/>' +
          '<path d="M40 38L34 25M40 38l6-13" stroke="#95d5b2" stroke-width="2" stroke-linecap="round"/>' +
          '</g></svg>',
        sapling: '<svg viewBox="0 0 80 80" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
          '<ellipse cx="40" cy="66" rx="23" ry="5.5" fill="#4f372b"/>' +
          '<g class="tree-sway">' +
          '<path d="M40 65V35" stroke="#7f5539" stroke-width="4.5" stroke-linecap="round"/>' +
          '<path d="M40 24L24 50h32L40 24z" fill="#2d6a4f"/>' +
          '<path d="M40 16L27 38h26L40 16z" fill="#52b788"/>' +
          '<circle cx="40" cy="15" r="2.2" fill="#95d5b2"/>' +
          '</g></svg>',
        young: '<svg viewBox="0 0 80 80" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
          '<ellipse cx="40" cy="68" rx="24" ry="5.5" fill="#4f372b"/>' +
          '<g class="tree-sway">' +
          '<rect x="37" y="48" width="6" height="20" rx="2" fill="#7f5539"/>' +
          '<path d="M40 29L19 54h42L40 29z" fill="#2d6a4f"/>' +
          '<path d="M40 20L22 42h36L40 20z" fill="#40916c"/>' +
          '<path d="M40 12L26 30h28L40 12z" fill="#74c69d"/>' +
          '<path d="M38 15l-6 10" stroke="#b7e4c7" stroke-width="1.6" stroke-linecap="round" opacity="0.65"/>' +
          '</g></svg>',
        full: '<svg viewBox="0 0 80 80" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
          '<ellipse cx="40" cy="70" rx="25" ry="5" fill="#2f4f3e"/>' +
          '<g class="tree-sway">' +
          '<path d="M36 69l1-18h6l1 18h-8z" fill="#6f4e37"/>' +
          '<path d="M40 34L14 60h52L40 34z" fill="#1b4332"/>' +
          '<path d="M40 24L17 48h46L40 24z" fill="#2d6a4f"/>' +
          '<path d="M40 16L21 37h38L40 16z" fill="#40916c"/>' +
          '<path d="M40 9L26 26h28L40 9z" fill="#74c69d"/>' +
          '<path d="M35 16l-4 7M31 31l-4 5" stroke="#d8f3dc" stroke-width="1.8" stroke-linecap="round" opacity="0.6"/>' +
          '<circle cx="40" cy="9" r="2" fill="#d8f3dc"/>' +
          '</g></svg>'
      }
    },

    sakura: {
      label: 'Sakura',
      stages: {
        seed: '<svg viewBox="0 0 80 80" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
          '<ellipse cx="40" cy="63" rx="22" ry="6" fill="#5c4033"/>' +
          '<path d="M18 63c3-6 11-10 22-10s19 4 22 10H18z" fill="#704e3d"/>' +
          '<g class="tree-sway">' +
          '<path d="M40 36c5.5 1 9 5.5 9 11 0 5-4 9-9 9s-9-4-9-9c0-5.5 3.5-10 9-11z" fill="#c97b84"/>' +
          '<path d="M40 36c0-3 2-5.5 4.8-7-.4 3-1.8 5.2-4.8 7z" fill="#ffcad4"/>' +
          '<circle cx="37" cy="46" r="2" fill="#ffe5ec" opacity="0.7"/>' +
          '</g></svg>',
        sprout: '<svg viewBox="0 0 80 80" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
          '<ellipse cx="40" cy="64" rx="22" ry="6" fill="#5c4033"/>' +
          '<path d="M20 64c4-5 10-8 20-8s16 3 20 8H20z" fill="#704e3d"/>' +
          '<g class="tree-sway">' +
          '<path d="M40 60c0-10 1-16 0-24" stroke="#8c5a67" stroke-width="3.6" stroke-linecap="round"/>' +
          '<path d="M40 43c-8-1-14-6-13-12 7 0 12 4 13 12z" fill="#f4acb7"/>' +
          '<path d="M40 40c8-2 14-7 14-14-8 0-13 5-14 14z" fill="#ffcad4"/>' +
          '<circle cx="40" cy="34" r="3" fill="#ffe5ec"/>' +
          '</g></svg>',
        sapling: '<svg viewBox="0 0 80 80" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
          '<ellipse cx="40" cy="66" rx="23" ry="5.5" fill="#4f372b"/>' +
          '<g class="tree-sway">' +
          '<path d="M40 64c-1-10 0-20 0-28" stroke="#6d4c5c" stroke-width="4.2" stroke-linecap="round"/>' +
          '<path d="M40 47l-10-8M40 41l10-7" stroke="#6d4c5c" stroke-width="2.8" stroke-linecap="round"/>' +
          '<circle cx="29" cy="36" r="9.5" fill="#f4acb7"/>' +
          '<circle cx="51" cy="33" r="9.5" fill="#ffcad4"/>' +
          '<circle cx="40" cy="24" r="11.5" fill="#ffe5ec"/>' +
          '<circle cx="38" cy="23" r="2" fill="#ff8fa3"/>' +
          '<circle cx="51" cy="33" r="1.8" fill="#ff8fa3"/>' +
          '</g></svg>',
        young: '<svg viewBox="0 0 80 80" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
          '<ellipse cx="40" cy="68" rx="24" ry="5.5" fill="#4f372b"/>' +
          '<g class="tree-sway">' +
          '<path d="M36 66c2-9 2-18 1-27h5c0 9 .2 18 2 27h-8z" fill="#5e4352"/>' +
          '<path d="M38 46l-10-9M42 43l10-8" stroke="#5e4352" stroke-width="3.2" stroke-linecap="round"/>' +
          '<circle cx="27" cy="34" r="13" fill="#ff8fa3"/>' +
          '<circle cx="53" cy="34" r="13" fill="#f4acb7"/>' +
          '<circle cx="40" cy="23" r="15" fill="#ffcad4"/>' +
          '<circle cx="34" cy="20" r="6" fill="#ffe5ec" opacity="0.75"/>' +
          '<circle cx="47" cy="29" r="2" fill="#fff0f3"/>' +
          '<ellipse cx="22" cy="54" rx="2.5" ry="1.4" transform="rotate(-25 22 54)" fill="#ffcad4"/>' +
          '</g></svg>',
        full: '<svg viewBox="0 0 80 80" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
          '<ellipse cx="40" cy="70" rx="26" ry="5.5" fill="#543c49"/>' +
          '<g class="tree-sway">' +
          '<path d="M34 69c2.5-10 2.8-19 2.5-29h7c-.3 10 0 19 2.5 29h-12z" fill="#5e4352"/>' +
          '<path d="M38 45c-6-4-11-8-15-11M42 43c6-4 11-7 15-10" stroke="#5e4352" stroke-width="3.8" stroke-linecap="round"/>' +
          '<circle cx="22" cy="35" r="14" fill="#ff8fa3"/>' +
          '<circle cx="58" cy="35" r="14" fill="#ff8fa3"/>' +
          '<circle cx="31" cy="25" r="15" fill="#f4acb7"/>' +
          '<circle cx="50" cy="25" r="14.5" fill="#f4acb7"/>' +
          '<circle cx="40" cy="21" r="16" fill="#ffcad4"/>' +
          '<circle cx="36" cy="16" r="7.5" fill="#ffe5ec" opacity="0.8"/>' +
          '<circle cx="24" cy="34" r="2.2" fill="#fff0f3"/>' +
          '<circle cx="48" cy="19" r="2.2" fill="#fff0f3"/>' +
          '<circle cx="56" cy="36" r="2" fill="#fff0f3"/>' +
          '<ellipse cx="18" cy="56" rx="2.8" ry="1.5" transform="rotate(-25 18 56)" fill="#ffcad4"/>' +
          '<ellipse cx="62" cy="53" rx="2.5" ry="1.4" transform="rotate(30 62 53)" fill="#ffe5ec"/>' +
          '</g></svg>'
      }
    },

    bamboo: {
      label: 'Bamboo',
      stages: {
        seed: '<svg viewBox="0 0 80 80" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
          '<ellipse cx="40" cy="63" rx="22" ry="6" fill="#5c4033"/>' +
          '<path d="M18 63c3-6 11-10 22-10s19 4 22 10H18z" fill="#704e3d"/>' +
          '<g class="tree-sway">' +
          '<path d="M32 57c1-12 4-21 8-25 4 4 7 13 8 25H32z" fill="#74c69d"/>' +
          '<path d="M33 50h14M35 42h10" stroke="#d8f3dc" stroke-width="1.8" stroke-linecap="round"/>' +
          '</g></svg>',
        sprout: '<svg viewBox="0 0 80 80" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
          '<ellipse cx="40" cy="64" rx="22" ry="6" fill="#5c4033"/>' +
          '<path d="M20 64c4-5 10-8 20-8s16 3 20 8H20z" fill="#704e3d"/>' +
          '<g class="tree-sway">' +
          '<rect x="37" y="34" width="6" height="27" rx="3" fill="#52b788"/>' +
          '<path d="M36 47h8M36 39h8" stroke="#d8f3dc" stroke-width="1.8" stroke-linecap="round"/>' +
          '<path d="M38 36c-7-1-12-4-14-9 6-1 11 2 14 9z" fill="#95d5b2"/>' +
          '<path d="M42 35c7-1 12-4 14-10-6 0-11 3-14 10z" fill="#74c69d"/>' +
          '</g></svg>',
        sapling: '<svg viewBox="0 0 80 80" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
          '<ellipse cx="40" cy="66" rx="23" ry="5.5" fill="#4f372b"/>' +
          '<g class="tree-sway">' +
          '<rect x="33" y="25" width="5.5" height="39" rx="2.5" fill="#52b788"/>' +
          '<rect x="43" y="33" width="5" height="31" rx="2.5" fill="#74c69d"/>' +
          '<path d="M32 51h7M32 39h7M42 53h7M42 43h7" stroke="#d8f3dc" stroke-width="1.7" stroke-linecap="round"/>' +
          '<path d="M34 28c-8-1-13-4-15-9 6 0 12 3 15 9z" fill="#95d5b2"/>' +
          '<path d="M38 30c6-2 11-5 13-10-6 0-11 4-13 10z" fill="#74c69d"/>' +
          '<path d="M47 36c7-1 11-4 13-8-5 0-10 3-13 8z" fill="#95d5b2"/>' +
          '</g></svg>',
        young: '<svg viewBox="0 0 80 80" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
          '<ellipse cx="40" cy="68" rx="24" ry="5.5" fill="#4f372b"/>' +
          '<g class="tree-sway">' +
          '<rect x="28" y="24" width="5" height="42" rx="2.5" fill="#40916c"/>' +
          '<rect x="37" y="18" width="6" height="48" rx="3" fill="#52b788"/>' +
          '<rect x="47" y="29" width="5" height="37" rx="2.5" fill="#74c69d"/>' +
          '<path d="M27 52h7M27 38h7M36 52h8M36 37h8M36 25h8M46 53h7M46 40h7" stroke="#d8f3dc" stroke-width="1.6" stroke-linecap="round"/>' +
          '<path d="M30 25c-8-1-13-4-15-9 6 0 11 3 15 9z" fill="#95d5b2"/>' +
          '<path d="M41 20c8-2 13-5 15-10-6 0-12 4-15 10z" fill="#b7e4c7"/>' +
          '<path d="M38 22c-7-2-12-5-14-10 6 0 11 4 14 10z" fill="#74c69d"/>' +
          '<path d="M51 31c7-1 11-4 13-8-5 0-10 3-13 8z" fill="#95d5b2"/>' +
          '</g></svg>',
        full: '<svg viewBox="0 0 80 80" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
          '<ellipse cx="40" cy="70" rx="26" ry="5.5" fill="#3e5c45"/>' +
          '<g class="tree-sway">' +
          '<rect x="24" y="24" width="5" height="44" rx="2.5" fill="#40916c"/>' +
          '<rect x="32" y="14" width="6" height="54" rx="3" fill="#52b788"/>' +
          '<rect x="42" y="18" width="6" height="50" rx="3" fill="#40916c"/>' +
          '<rect x="51" y="27" width="5" height="41" rx="2.5" fill="#74c69d"/>' +
          '<path d="M23 53h7M23 39h7M31 54h8M31 39h8M31 25h8M41 53h8M41 37h8M41 25h8M50 53h7M50 40h7" stroke="#d8f3dc" stroke-width="1.6" stroke-linecap="round"/>' +
          '<path d="M26 26c-8-1-13-5-15-10 7 0 12 3 15 10z" fill="#74c69d"/>' +
          '<path d="M35 16c-8-2-13-6-14-11 7 0 12 4 14 11z" fill="#b7e4c7"/>' +
          '<path d="M37 16c8-2 13-5 15-10-6 0-12 4-15 10z" fill="#95d5b2"/>' +
          '<path d="M47 22c8-2 14-5 16-10-7 0-12 4-16 10z" fill="#b7e4c7"/>' +
          '<path d="M55 30c7-1 12-4 14-9-6 0-11 4-14 9z" fill="#95d5b2"/>' +
          '</g></svg>'
      }
    }
  };

  /** Cute withered tree SVG shown when Garden Strict Mode triggers on early reset. */
  const WITHERED_TREE_SVG =
    '<svg viewBox="0 0 80 80" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
    '<ellipse cx="40" cy="69" rx="23" ry="5.5" fill="#4b3c35"/>' +
    '<path d="M21 69c4-5 10-8 19-8s15 3 19 8H21z" fill="#635047"/>' +
    '<path d="M40 66c-1-12-2-22 2-33" stroke="#8c7265" stroke-width="5.5" stroke-linecap="round"/>' +
    '<path d="M40 50c-7-4-13-1-17 3" stroke="#8c7265" stroke-width="3" stroke-linecap="round"/>' +
    '<path d="M41 44c6-4 13-1 17 3" stroke="#8c7265" stroke-width="3" stroke-linecap="round"/>' +
    '<path d="M41 36c-4-4-8-3-11-1M41 35c4-4 7-3 10-1" stroke="#8c7265" stroke-width="2.4" stroke-linecap="round"/>' +
    '<path d="M23 53c-3 1-5 4-4 6 3 0 5-2 4-6z" fill="#b07d56"/>' +
    '<ellipse cx="30" cy="66" rx="3.2" ry="1.6" transform="rotate(-14 30 66)" fill="#b07d56"/>' +
    '<ellipse cx="52" cy="67" rx="3" ry="1.5" transform="rotate(18 52 67)" fill="#946b4c"/>' +
    '</svg>';

  const GARDEN_STORAGE_KEY = 'focusTimer.garden.v1';
  const HISTORY_STORAGE_KEY = 'focusTimer.history.v1';
  const STORAGE_KEY = 'focusTimer.settings.v1';
  const DB_NAME = 'focusTimerDB';
  const DB_STORE = 'backgrounds';

  /** Labels and status text for each timer mode. */
  const MODES = {
    focus: { label: 'Focus',       status: 'Time to focus' },
    short: { label: 'Short break', status: 'Take a short break' },
    long:  { label: 'Long break',  status: 'Take a long break' },
    flow:  { label: 'Flow',        status: 'Open-ended deep focus' }
  };

  /** Offline canvas weather overlays rendered behind UI. */
  const WEATHER_EFFECTS = {
    none:      { label: 'None',          icon: '⊘' },
    rain:      { label: 'Rain',          icon: '🌧' },
    snow:      { label: 'Snow',          icon: '❄' },
    fireflies: { label: 'Fireflies',     icon: '✨' },
    sakura:    { label: 'Sakura petals', icon: '🌸' },
    leaves:    { label: 'Drifting leaves', icon: '🍃' }
  };

  /**
   * Procedural Web Audio ambient sounds (all synthesized offline, no audio files).
   * Order here is the order of the tiles in the Sounds mixer.
   */
  const AMBIENT_SOUNDS = {
    rain: {
      label: 'Rain', sub: 'Soft rainfall',
      icon: '<path d="M7 13.5h10a3.5 3.5 0 0 0 .3-6.98A5.5 5.5 0 0 0 6.6 6.1 3.75 3.75 0 0 0 7 13.5z"/><path d="M8 17l-1 3M12 17l-1 3M16 17l-1 3"/>'
    },
    thunder: {
      label: 'Thunder', sub: 'Distant storm',
      icon: '<path d="M7 13.5h10a3.5 3.5 0 0 0 .3-6.98A5.5 5.5 0 0 0 6.6 6.1 3.75 3.75 0 0 0 7 13.5z"/><path d="M12.6 15.2l-2 3h3l-2 3.3"/>'
    },
    waves: {
      label: 'Ocean', sub: 'Rolling surf',
      icon: '<path d="M2 9c2 0 2-2 4-2s2 2 4 2 2-2 4-2 2 2 4 2 2-2 4-2"/><path d="M2 14c2 0 2-2 4-2s2 2 4 2 2-2 4-2 2 2 4 2 2-2 4-2"/><path d="M2 19c2 0 2-2 4-2s2 2 4 2 2-2 4-2 2 2 4 2 2-2 4-2"/>'
    },
    stream: {
      label: 'Stream', sub: 'Babbling creek',
      icon: '<path d="M12 3s-5 5.5-5 9a5 5 0 0 0 10 0c0-3.5-5-9-5-9z"/><path d="M9.6 13.2a2.5 2.5 0 0 0 2.4 2.3"/>'
    },
    wind: {
      label: 'Wind', sub: 'Mountain breeze',
      icon: '<path d="M3 8h11a3 3 0 1 0-3-3"/><path d="M3 12h15a3 3 0 1 1-3 3"/><path d="M3 16h7"/>'
    },
    birds: {
      label: 'Birds', sub: 'Forest morning',
      icon: '<path d="M3 10c2-1.6 3.6-1.6 4.6 0 1-1.6 2.6-1.6 4.6 0"/><path d="M11.8 16c2-1.6 3.6-1.6 4.6 0 1-1.6 2.6-1.6 4.6 0"/>'
    },
    chimes: {
      label: 'Wind chime', sub: 'Glass bell on the porch',
      icon: '<path d="M12 2.5v3"/><path d="M7 12.5c0-3.1 2.2-5.4 5-5.4s5 2.3 5 5.4z"/><path d="M12 12.5v3.2"/><path d="M10.6 15.7h2.8l-.5 5.8h-1.8z"/>'
    },
    insects: {
      label: 'Summer insects', sub: 'Cicadas and crickets',
      icon: '<path d="M12 5.2c1.5 0 2.5 1.2 2.5 2.8v6.6c0 2.3-1.1 4.2-2.5 4.2s-2.5-1.9-2.5-4.2V8c0-1.6 1-2.8 2.5-2.8z"/><path d="M9.6 9.2C6.6 9.8 4.6 12.2 4.6 15.6c2.3 0 4.1-1 4.9-2.5M14.4 9.2c3 .6 5 3 5 6.4-2.3 0-4.1-1-4.9-2.5"/><path d="M10.7 5.4 9.2 3.6M13.3 5.4l1.5-1.8"/>'
    },
    fire: {
      label: 'Fireplace', sub: 'Crackling logs',
      icon: '<path d="M12 21c-3.9 0-6.5-2.6-6.5-6 0-3.2 2.2-5 3.6-7.4.4 1.6 1.4 2.6 2.4 3 0-2.9 1-5.6 3.3-7.6.3 3 1.7 4.5 3 6.4A7 7 0 0 1 18.5 15c0 3.4-2.6 6-6.5 6z"/><path d="M12 21c-1.6 0-2.8-1.1-2.8-2.7 0-1.5 1.1-2.4 2-3.6.3.8 1 1.3 1.6 1.5.4-.8 1-1.4 1.6-1.9.3 1.2.4 2 .4 2.9 0 2.2-1.2 3.8-2.8 3.8z"/>'
    },
    brown: {
      label: 'Brown noise', sub: 'Deep focus hum',
      icon: '<path d="M2 12h2.5l2-5 3 10 3-12 3 14 2.5-9 1.5 2H22"/>'
    }
  };
  const AMBIENT_CHANNELS = Object.keys(AMBIENT_SOUNDS);

  /**
   * "Spaces": one tap sets a living scene, weather overlay, mood theme and sound mix.
   * scene = id in scenes.js, weather = key in WEATHER_EFFECTS, theme = key in MOOD_THEMES,
   * sounds = { channel: volume 0..1 } (every other channel is muted).
   */
  const SPACES = [
    { id: 'summerHill',  name: 'Summer Hill',  desc: 'Tall clouds and wind in the grass', scene: 'summerHill',  weather: 'leaves', theme: 'meadow',  sounds: { wind: 0.3, birds: 0.3, chimes: 0.26 } },
    { id: 'harbourTown', name: 'Harbour Town', desc: 'Red roofs above a calm sea',        scene: 'harbourTown', weather: 'none',   theme: 'harbour', sounds: { waves: 0.42, birds: 0.16, wind: 0.14 } },
    { id: 'mossyForest', name: 'Mossy Forest', desc: 'Sunbeams, ferns and a stream',      scene: 'mossyForest', weather: 'none',   theme: 'moss',    sounds: { stream: 0.48, birds: 0.26 } },
    { id: 'paddyDusk',   name: 'Paddy Fields', desc: 'Rice terraces as the light goes',   scene: 'paddyDusk',   weather: 'none',   theme: 'sky',     sounds: { insects: 0.32, wind: 0.16, chimes: 0.14 } },
    { id: 'rainyWindow', name: 'Rainy Window', desc: 'Desk lamp, tea and a wet night',    scene: 'rainyWindow', weather: 'none',   theme: 'lantern', sounds: { rain: 0.55, thunder: 0.16, brown: 0.14 } }
  ];

  /** Procedural Web Audio end-of-session chimes. */
  const CHIME_SOUNDS = {
    zenBowl:   { label: 'Zen bowl',     icon: '🥣' },
    marimba:   { label: 'Soft marimba', icon: '🪵' },
    warmChord: { label: 'Warm chord',   icon: '🎹' },
    classic:   { label: 'Classic bell', icon: '🔔' }
  };

  /**
   * Five storybook mood themes. Accents are light, painted colours: every label on an
   * accent fill is ink (#1d2829), and the CSS darkens them for text on paper surfaces.
   */
  const MOOD_THEMES = {
    meadow: {
      label: 'Meadow',
      gradientId: 'grad:theme-meadow',
      swatch: 'linear-gradient(135deg, #3f7a3a 0%, #a6d17a 100%)',
      css: 'radial-gradient(ellipse at 24% 20%, rgba(255, 236, 190, 0.26) 0%, transparent 52%), linear-gradient(170deg, #2b5566 0%, #3b6f55 52%, #5f8a45 100%)',
      accents: { focus: '#a6d17a', short: '#8fd0e6', long: '#f2c76e', flow: '#86d3a4', halo: '#b8df8e' }
    },
    sky: {
      label: 'Sky',
      gradientId: 'grad:theme-sky',
      swatch: 'linear-gradient(135deg, #2f6fa8 0%, #8cc7f0 100%)',
      css: 'radial-gradient(ellipse at 70% 24%, rgba(255, 240, 214, 0.22) 0%, transparent 50%), linear-gradient(170deg, #1c4870 0%, #336f9e 55%, #6b97b4 100%)',
      accents: { focus: '#8cc7f0', short: '#a6dcc4', long: '#f4c98e', flow: '#9ad7f2', halo: '#b5daf5' }
    },
    harbour: {
      label: 'Harbour',
      gradientId: 'grad:theme-harbour',
      swatch: 'linear-gradient(135deg, #8f3b2a 0%, #f4a274 100%)',
      css: 'radial-gradient(ellipse at 76% 70%, rgba(255, 196, 140, 0.28) 0%, transparent 55%), linear-gradient(170deg, #22435a 0%, #6a4a44 58%, #b06e4c 100%)',
      accents: { focus: '#f4a274', short: '#8fd3d9', long: '#f4cf7a', flow: '#f5b98d', halo: '#f6b48a' }
    },
    moss: {
      label: 'Moss',
      gradientId: 'grad:theme-moss',
      swatch: 'linear-gradient(135deg, #2c4a2a 0%, #b0d184 100%)',
      css: 'radial-gradient(ellipse at 30% 16%, rgba(230, 240, 170, 0.2) 0%, transparent 48%), linear-gradient(170deg, #14271e 0%, #22402b 55%, #4a6a37 100%)',
      accents: { focus: '#b0d184', short: '#9ed6c3', long: '#e8c77f', flow: '#c2dd95', halo: '#9cc775' }
    },
    lantern: {
      label: 'Lantern',
      gradientId: 'grad:theme-lantern',
      swatch: 'linear-gradient(135deg, #1d2b33 0%, #f5b85c 100%)',
      css: 'radial-gradient(ellipse at 28% 72%, rgba(245, 184, 92, 0.26) 0%, transparent 55%), linear-gradient(170deg, #0f171c 0%, #1a2830 55%, #29312f 100%)',
      accents: { focus: '#f5b85c', short: '#9fd3c7', long: '#f2a37a', flow: '#f7cf7d', halo: '#f0a845' }
    }
  };
  /** Themes from before the storybook redesign, mapped to their closest new theme. */
  const THEME_MIGRATION = {
    midnightViolet: 'lantern',
    matchaForest: 'moss',
    warmAmber: 'harbour',
    nordicIce: 'sky',
    sakuraDusk: 'meadow'
  };

  /** 50 curated offline focus & mindfulness quotes. */
  const FOCUS_QUOTES = [
    'Focus is the art of knowing what to ignore.',
    'Small, unhurried steps still carry you miles.',
    'Do one thing well right now.',
    'Calm mind, steady hands, clear work.',
    'Where your attention goes, your energy flows.',
    'Simplicity is subtracting the obvious and adding the meaningful.',
    'Begin quietly; momentum will find you.',
    'Depth over speed builds things that last.',
    'Protect this hour from noise.',
    'Progress hides inside patient repetition.',
    'Rest is part of the rhythm, not an interruption.',
    'Clear the desk, clear the mind.',
    'One finished task outweighs ten half-started plans.',
    'Attention is the rarest and purest form of generosity.',
    'Stay with the problem a little longer.',
    'Silence gives good ideas room to breathe.',
    'You do not have to finish everything today—only the next true step.',
    'Consistency outlasts intensity.',
    'Slow is smooth, and smooth becomes fast.',
    'Craftsmanship begins with caring about the unseen details.',
    'Let go of urgency; keep hold of purpose.',
    'A quiet mind hears solutions louder than worry.',
    'Make the next twenty-five minutes count.',
    'Focus turns scattered hours into meaningful work.',
    'Breathe in clarity, breathe out distraction.',
    'Great work grows from ordinary days well spent.',
    'Keep the promise you made to your future self.',
    'When in doubt, narrow the scope and finish.',
    'Discipline is choosing what you want most over what you want now.',
    'Notice the wandering thought, then gently return.',
    'Action cures hesitation.',
    'Less clutter, more flow.',
    'Today’s quiet effort is tomorrow’s effortless skill.',
    'Be fully where your hands are.',
    'Good systems carry you when motivation sleeps.',
    'Start before it feels perfect.',
    'Guard your mornings like treasure.',
    'A single focused hour beats a distracted afternoon.',
    'Patience is a form of strength.',
    'Leave room between tasks to notice how far you have come.',
    'Water carves stone not by force, but by returning.',
    'Done with care is better than rushed.',
    'Quiet progress needs no audience.',
    'Every tree in the forest began as a single seed.',
    'Simplify until only the essential remains.',
    'Give your work the gift of undivided presence.',
    'Pause, soften your shoulders, and continue.',
    'Mastery is patience practiced daily.',
    'Create more than you consume today.',
    'Stillness is where focus renews itself.'
  ];

  /** 3 = the storybook redesign (painted scenes, paper/ink interface). */
  const UI_VERSION = 3;

  /** Everything we persist in localStorage, with default values. */
  const DEFAULT_SETTINGS = {
    durations: { focus: 35, short: 5, long: 15 }, // minutes
    longBreakInterval: 4,      // long break after every N focus sessions
    autoStartBreaks: false,
    autoStartFocus: false,
    soundEnabled: true,
    chimeSound: 'zenBowl',     // key in CHIME_SOUNDS
    volume: 0.6,               // 0..1
    notifications: false,
    dim: 0.4,                  // background overlay darkness 0..0.85
    timerStyle: 'default',     // key in TIMER_STYLES
    timerFont: 'storybook',    // key in TIMER_FONTS
    minStreakMinutes: 25,      // minimum minutes in a focus session for streak
    mode: 'focus',             // last selected mode
    backgroundId: null,        // last selected background
    completedFocus: 0,         // focus sessions finished today
    statsDate: '',             // local YYYY-MM-DD that completedFocus belongs to
    currentStreak: 0,          // consecutive qualifying days
    longestStreak: 0,          // best streak ever achieved
    dailyFocusMinutes: {},     // { "YYYY-MM-DD": number } in local timezone
    qualifiedDays: {},         // { "YYYY-MM-DD": true } for days with >= 1 qualifying session
    focusTask: '',             // current focus task label (also default Garden tree note)
    focusTaskDone: false,      // completion checkbox state for current focus task
    hiddenPurposes: [],        // lowercase subjects dismissed from quick purpose chips
    historyFilter: 'today',    // 'today' | '7days' | 'all'
    scratchpad: '',            // quick brain-dump scratchpad contents
    weatherEffect: 'none',     // key in WEATHER_EFFECTS
    moodTheme: 'meadow',       // key in MOOD_THEMES
    uiGrade: 'auto',           // 'auto' (follow the scene) | 'paper' | 'ink'
    uiVersion: UI_VERSION,     // bumps once per redesign so older saves can be moved over
    userName: '',              // optional personalized greeting name
    quotesEnabled: true,       // show offline focus quotes corner pill
    zenMode: true,             // auto-hide peripheral UI after 5s idle while running
    breathingGuide: true,      // show 4-4-6 breathing ring during breaks
    ambient: AMBIENT_CHANNELS.reduce((acc, ch) => {
      acc[ch] = { volume: 0, muted: true };   // { channel: { volume 0..1, muted } }
      return acc;
    }, {})
  };

  /** Built-in CSS gradients, used when no images are available. */
  const BUILTIN_GRADIENTS = [
    { id: 'grad:dusk',   name: 'Dusk',   css: 'linear-gradient(135deg, #1e1b4b 0%, #6d2e6b 45%, #e0845e 100%)' },
    { id: 'grad:ocean',  name: 'Ocean',  css: 'linear-gradient(160deg, #0b1d2b 0%, #12465e 50%, #2a8a8f 100%)' },
    { id: 'grad:forest', name: 'Forest', css: 'linear-gradient(150deg, #0c1f17 0%, #1d4a36 50%, #6f9a5e 100%)' },
    { id: 'grad:aurora', name: 'Aurora', css: 'radial-gradient(ellipse at 20% 25%, rgba(45,212,191,0.45) 0%, transparent 50%), radial-gradient(ellipse at 80% 30%, rgba(167,139,250,0.5) 0%, transparent 55%), linear-gradient(180deg, #050816 0%, #111a33 100%)' },
    { id: 'grad:ember',  name: 'Ember',  css: 'linear-gradient(140deg, #1a0f0f 0%, #5c1f1f 50%, #c2672f 100%)' },
    { id: 'grad:mist',   name: 'Mist',   css: 'linear-gradient(180deg, #f2b8a2 0%, #d99bb5 40%, #6f6bb0 100%)' },
    { id: 'grad:slate',  name: 'Slate',  css: 'linear-gradient(180deg, #2a2d34 0%, #474b54 100%)' }
  ];

  /* ------------------------------------------------------------------------
     2. SMALL HELPERS
     ------------------------------------------------------------------------ */

  const $ = (sel) => document.querySelector(sel);

  /** Parse an integer and clamp it to [min, max]; return fallback if invalid. */
  function clampInt(value, min, max, fallback) {
    const n = parseInt(value, 10);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, n));
  }

  /** Same idea for floats. */
  function clampNum(value, min, max, fallback) {
    const n = parseFloat(value);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, n));
  }

  /** Strict local-timezone "YYYY-MM-DD" key (never UTC). */
  function dateKey(date) {
    const d = date || new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return y + '-' + m + '-' + day;
  }

  /** Local "YYYY-MM-DD" key for today. */
  function todayKey() {
    return dateKey(new Date());
  }

  /** Normalize unpadded "YYYY-M-D" keys to "YYYY-MM-DD". */
  function normalizeDateKey(key) {
    if (typeof key !== 'string') return '';
    const match = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(key.trim());
    if (!match) return '';
    return match[1] + '-' + match[2].padStart(2, '0') + '-' + match[3].padStart(2, '0');
  }

  /** Step a local "YYYY-MM-DD" key by deltaDays using local noon to dodge DST shifts. */
  function shiftDateKey(yyyyMmDd, deltaDays) {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(yyyyMmDd);
    if (!match) return '';
    const d = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12, 0, 0, 0);
    d.setDate(d.getDate() + deltaDays);
    return dateKey(d);
  }

  /**
   * Recompute currentStreak and longestStreak from qualifiedDays in local time.
   * If yesterday was missed (and today has no qualifying session yet), currentStreak resets to 0.
   */
  function recalculateStreak(s, referenceToday) {
    const today = referenceToday || todayKey();
    const yesterday = shiftDateKey(today, -1);
    const qualified = s.qualifiedDays || {};

    let cursor = qualified[today] ? today : (qualified[yesterday] ? yesterday : '');
    let streak = 0;
    while (cursor && qualified[cursor]) {
      streak += 1;
      cursor = shiftDateKey(cursor, -1);
    }

    s.currentStreak = streak;
    s.longestStreak = Math.max(clampInt(s.longestStreak, 0, 99999, 0), streak);
    return s;
  }

  /** Milliseconds → { text, minutes, seconds } (rounds up, so 00:00 only appears at the very end). */
  function formatParts(ms) {
    const totalSec = Math.max(0, Math.ceil(ms / 1000));
    const minutes = String(Math.floor(totalSec / 60)).padStart(2, '0');
    const seconds = String(totalSec % 60).padStart(2, '0');
    return { text: minutes + ':' + seconds, minutes, seconds };
  }

  /** Milliseconds → { text, minutes, seconds } for count-up Flow mode (starts cleanly at 00:00). */
  function formatFlowParts(ms) {
    const totalSec = Math.max(0, Math.floor(ms / 1000));
    const minutes = String(Math.floor(totalSec / 60)).padStart(2, '0');
    const seconds = String(totalSec % 60).padStart(2, '0');
    return { text: minutes + ':' + seconds, minutes, seconds };
  }

  function formatTime(ms) {
    return formatParts(ms).text;
  }

  /** "my_photo-01.jpg" → "my photo 01" */
  function fileNameToLabel(fileName) {
    return String(fileName).split('/').pop().replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim() || 'Image';
  }

  /** Short message bubble at the bottom of the screen. */
  let toastTimer = null;
  function toast(message) {
    const el = els.toast;
    el.textContent = message;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 3000);
  }

  /** Cached DOM references (filled in init). */
  const els = {};

  /* ------------------------------------------------------------------------
     3. SETTINGS (localStorage)
     ------------------------------------------------------------------------ */

  /** Load settings, merge them with the defaults, and validate every field. */
  function loadSettings() {
    let saved = {};
    try {
      saved = JSON.parse(localStorage.getItem(STORAGE_KEY)) || {};
    } catch (e) {
      saved = {}; // corrupted JSON or storage unavailable → use defaults
    }

    const s = Object.assign({}, DEFAULT_SETTINGS, saved);
    s.durations = Object.assign({}, DEFAULT_SETTINGS.durations, saved.durations);

    Object.keys(DEFAULT_SETTINGS.durations).forEach((k) => {
      s.durations[k] = clampInt(s.durations[k], 1, 180, DEFAULT_SETTINGS.durations[k]);
    });
    s.longBreakInterval = clampInt(s.longBreakInterval, 2, 12, DEFAULT_SETTINGS.longBreakInterval);
    s.minStreakMinutes = clampInt(s.minStreakMinutes, 1, 180, DEFAULT_SETTINGS.minStreakMinutes);
    s.volume = clampNum(s.volume, 0, 1, DEFAULT_SETTINGS.volume);
    s.dim = clampNum(s.dim, 0, 0.85, DEFAULT_SETTINGS.dim);
    s.autoStartBreaks = !!s.autoStartBreaks;
    s.autoStartFocus = !!s.autoStartFocus;
    s.soundEnabled = !!s.soundEnabled;
    s.notifications = !!s.notifications;
    if (!MODES[s.mode]) s.mode = 'focus';
    if (!TIMER_STYLES[s.timerStyle]) s.timerStyle = DEFAULT_SETTINGS.timerStyle;
    if (!TIMER_FONTS[s.timerFont]) s.timerFont = DEFAULT_SETTINGS.timerFont;
    s.completedFocus = clampInt(s.completedFocus, 0, 9999, 0);
    s.currentStreak = clampInt(s.currentStreak, 0, 99999, 0);
    s.longestStreak = clampInt(s.longestStreak, 0, 99999, 0);

    // Sanitize daily focus minutes history { "YYYY-MM-DD": minutes }
    const cleanMinutes = {};
    if (s.dailyFocusMinutes && typeof s.dailyFocusMinutes === 'object') {
      Object.keys(s.dailyFocusMinutes).forEach((k) => {
        const nk = normalizeDateKey(k);
        const mins = Number(s.dailyFocusMinutes[k]);
        if (nk && Number.isFinite(mins) && mins >= 0) {
          cleanMinutes[nk] = (cleanMinutes[nk] || 0) + Math.round(mins);
        }
      });
    }
    s.dailyFocusMinutes = cleanMinutes;

    // Sanitize qualified days history { "YYYY-MM-DD": true }
    const cleanQualified = {};
    if (s.qualifiedDays && typeof s.qualifiedDays === 'object') {
      Object.keys(s.qualifiedDays).forEach((k) => {
        const nk = normalizeDateKey(k);
        if (nk && s.qualifiedDays[k]) cleanQualified[nk] = true;
      });
    }
    s.qualifiedDays = cleanQualified;

    s.focusTask = typeof s.focusTask === 'string' ? s.focusTask.slice(0, 80) : '';
    s.focusTaskDone = Boolean(s.focusTaskDone);
    s.hiddenPurposes = Array.isArray(s.hiddenPurposes)
      ? Array.from(new Set(
          s.hiddenPurposes
            .filter((x) => typeof x === 'string' && x.trim())
            .map((x) => x.trim().toLowerCase())
        )).slice(0, 100)
      : [];
    if (s.historyFilter !== 'today' && s.historyFilter !== '7days' && s.historyFilter !== 'all') {
      s.historyFilter = DEFAULT_SETTINGS.historyFilter;
    }
    s.scratchpad = typeof s.scratchpad === 'string' ? s.scratchpad.slice(0, 10000) : '';
    if (!WEATHER_EFFECTS[s.weatherEffect]) s.weatherEffect = DEFAULT_SETTINGS.weatherEffect;
    if (THEME_MIGRATION[s.moodTheme]) s.moodTheme = THEME_MIGRATION[s.moodTheme];
    if (!MOOD_THEMES[s.moodTheme]) s.moodTheme = DEFAULT_SETTINGS.moodTheme;
    if (s.uiGrade !== 'paper' && s.uiGrade !== 'ink') s.uiGrade = 'auto';

    // Storybook redesign: an existing save moves onto the new look once
    // (your own uploaded image stays your background).
    if (saved.uiVersion !== UI_VERSION) {
      if (Object.keys(saved).length) {
        const savedBg = typeof saved.backgroundId === 'string' ? saved.backgroundId : '';
        if (savedBg.indexOf('user:') !== 0) s.backgroundId = 'scene:summerHill';
        if (!saved.timerFont || saved.timerFont === 'light') s.timerFont = 'storybook';
        // The old default theme becomes the one painted for Summer Hill; a theme you picked maps across.
        if (!saved.moodTheme || saved.moodTheme === 'midnightViolet') s.moodTheme = DEFAULT_SETTINGS.moodTheme;
      }
      s.uiVersion = UI_VERSION;
    }
    if (!CHIME_SOUNDS[s.chimeSound]) s.chimeSound = DEFAULT_SETTINGS.chimeSound;
    s.userName = typeof s.userName === 'string' ? s.userName.trim().slice(0, 32) : '';
    s.quotesEnabled = saved.quotesEnabled !== undefined ? Boolean(saved.quotesEnabled) : DEFAULT_SETTINGS.quotesEnabled;
    s.zenMode = saved.zenMode !== undefined ? Boolean(saved.zenMode) : DEFAULT_SETTINGS.zenMode;
    s.breathingGuide = saved.breathingGuide !== undefined ? Boolean(saved.breathingGuide) : DEFAULT_SETTINGS.breathingGuide;

    const cleanAmbient = {};
    const savedAmbient = saved.ambient && typeof saved.ambient === 'object' ? saved.ambient : {};
    AMBIENT_CHANNELS.forEach((ch) => {
      const entry = savedAmbient[ch] && typeof savedAmbient[ch] === 'object' ? savedAmbient[ch] : {};
      const vol = clampNum(entry.volume, 0, 1, 0);
      const muted = vol <= 0 ? true : (typeof entry.muted === 'boolean' ? entry.muted : false);
      cleanAmbient[ch] = { volume: vol, muted: muted };
    });
    s.ambient = cleanAmbient;

    // The daily session counter resets on a new local day; streak stays accurate too
    const today = todayKey();
    s.statsDate = normalizeDateKey(s.statsDate);
    if (s.statsDate !== today) {
      s.statsDate = today;
      s.completedFocus = 0;
    }
    recalculateStreak(s, today);
    return s;
  }

  function saveSettings() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    } catch (e) {
      console.warn('Could not save settings:', e);
    }
  }

  /* Loaded in init() once TIMER_STYLES is defined. */
  let settings = null;

  /* ------------------------------------------------------------------------
     4. SOUND: a soft bell chime synthesised with the Web Audio API.
     The AudioContext is created on the first click of Start, because browsers
     block audio until the user has interacted with the page.
     ------------------------------------------------------------------------ */

  const sound = {
    ctx: null,

    /** Create or resume the AudioContext. Call this from a user gesture. */
    unlock() {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      if (!this.ctx) this.ctx = new AC();
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return this.ctx;
    },

    /** Play the selected end-of-timer chime. force=true ignores the "sound off" setting (Preview button). */
    chime(force) {
      if (!settings.soundEnabled && !force) return;
      const ctx = this.unlock();
      if (!ctx) return;

      const master = ctx.createGain();
      master.gain.value = settings.volume;
      master.connect(ctx.destination);

      const t0 = ctx.currentTime + 0.04;
      const choice = (settings && CHIME_SOUNDS[settings.chimeSound]) ? settings.chimeSound : 'zenBowl';
      if (choice === 'zenBowl') {
        this.playZenBowl(ctx, master, t0);
      } else if (choice === 'marimba') {
        this.playMarimba(ctx, master, t0);
      } else if (choice === 'warmChord') {
        this.playWarmChord(ctx, master, t0);
      } else {
        this.playClassic(ctx, master, t0);
      }
      setTimeout(() => { try { master.disconnect(); } catch (_) {} }, 5500);
    },

    /** Warm resonant singing bowl strike + gentle fifth bloom. */
    playZenBowl(ctx, out, t0) {
      const strike = (baseFreq, start, gainPeak, dur) => {
        const partials = [
          [1, 1.0],
          [1.003, 0.55],
          [2.76, 0.24],
          [5.1, 0.08]
        ];
        partials.forEach(([mult, rel]) => {
          const env = ctx.createGain();
          env.gain.setValueAtTime(0.0001, start);
          env.gain.linearRampToValueAtTime(gainPeak * rel, start + 0.028);
          env.gain.exponentialRampToValueAtTime(0.0001, start + dur / (mult > 2 ? 1.45 : 1));
          env.connect(out);

          const osc = ctx.createOscillator();
          osc.type = 'sine';
          osc.frequency.value = baseFreq * mult;
          osc.connect(env);
          osc.start(start);
          osc.stop(start + dur + 0.1);
        });
      };
      strike(220, t0, 0.26, 3.6);
      strike(329.63, t0 + 1.35, 0.16, 3.1);
    },

    /** Woody percussive marimba arpeggio (C5 E5 G5 C6). */
    playMarimba(ctx, out, t0) {
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1900;
      lp.Q.value = 0.7;
      lp.connect(out);

      const hit = (freq, start) => {
        const bodyEnv = ctx.createGain();
        bodyEnv.gain.setValueAtTime(0.0001, start);
        bodyEnv.gain.linearRampToValueAtTime(0.32, start + 0.008);
        bodyEnv.gain.exponentialRampToValueAtTime(0.0001, start + 0.62);
        bodyEnv.connect(lp);

        const bodyOsc = ctx.createOscillator();
        bodyOsc.type = 'triangle';
        bodyOsc.frequency.value = freq;
        bodyOsc.connect(bodyEnv);
        bodyOsc.start(start);
        bodyOsc.stop(start + 0.68);

        const woodEnv = ctx.createGain();
        woodEnv.gain.setValueAtTime(0.0001, start);
        woodEnv.gain.linearRampToValueAtTime(0.14, start + 0.004);
        woodEnv.gain.exponentialRampToValueAtTime(0.0001, start + 0.075);
        woodEnv.connect(lp);

        const woodOsc = ctx.createOscillator();
        woodOsc.type = 'sine';
        woodOsc.frequency.value = freq * 4;
        woodOsc.connect(woodEnv);
        woodOsc.start(start);
        woodOsc.stop(start + 0.1);
      };

      const notes = [523.25, 659.25, 783.99, 1046.5];
      for (let round = 0; round < 2; round++) {
        notes.forEach((freq, i) => hit(freq, t0 + round * 1.2 + i * 0.16));
      }
    },

    /** Lush major-9th synth pad swell resolving calmly. */
    playWarmChord(ctx, out, t0) {
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1450;
      lp.Q.value = 0.6;
      lp.connect(out);

      const pad = (freqs, start, dur) => {
        freqs.forEach((freq) => {
          [-2.5, 2.5].forEach((detuneCents) => {
            const env = ctx.createGain();
            env.gain.setValueAtTime(0.0001, start);
            env.gain.linearRampToValueAtTime(0.055, start + 0.28);
            env.gain.exponentialRampToValueAtTime(0.0001, start + dur);
            env.connect(lp);

            const osc = ctx.createOscillator();
            osc.type = 'triangle';
            osc.frequency.value = freq;
            osc.detune.value = detuneCents;
            osc.connect(env);
            osc.start(start);
            osc.stop(start + dur + 0.1);
          });
        });
      };

      pad([349.23, 440.0, 523.25, 659.25, 783.99], t0, 2.5);
      pad([261.63, 392.0, 493.88, 587.33, 659.25], t0 + 1.25, 2.9);
    },

    /** Rising four-note bell arpeggio (E5 G5 B5 E6), played twice. */
    playClassic(ctx, out, t0) {
      const notes = [659.25, 783.99, 987.77, 1318.51];
      for (let round = 0; round < 2; round++) {
        notes.forEach((freq, i) => this.bell(ctx, out, freq, t0 + round * 1.4 + i * 0.18));
      }
    },

    /** One bell-like note: a sine wave plus a quiet overtone, with a fast attack and long decay. */
    bell(ctx, out, freq, t) {
      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, t);
      env.gain.exponentialRampToValueAtTime(0.22, t + 0.015);
      env.gain.exponentialRampToValueAtTime(0.0001, t + 1.6);
      env.connect(out);

      [[1, 1], [2.76, 0.22]].forEach(([mult, amp]) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = freq * mult;
        g.gain.value = amp;
        osc.connect(g);
        g.connect(env);
        osc.start(t);
        osc.stop(t + 1.7);
      });
    }
  };

  /* ------------------------------------------------------------------------
     4b. AMBIENT SOUND MIXER (procedural Web Audio API soundscapes)
     Brown Noise, Soft Rain, and Ocean Waves synthesized completely offline
     using AudioBuffer loops, BiquadFilters, and slow LFOs.
     ------------------------------------------------------------------------ */

  const AMBIENT_MAX_GAIN = {
    brown:   0.62,
    rain:    0.55,
    waves:   0.72,
    thunder: 0.85,
    stream:  0.6,
    wind:    0.62,
    birds:   0.55,
    chimes:  0.6,
    insects: 0.42,
    fire:    0.75
  };
  /** Channels whose sound is made of scheduled events rather than a loop. */
  const AMBIENT_EVENT_CHANNELS = { birds: true, thunder: true, chimes: true };

  const ambientAudio = {
    masterGain: null,
    buffers: null,
    bufferSampleRate: 0,
    extra: null,          // lazily built buffers for fire / stream / birds / thunder
    extraSampleRate: 0,
    channels: {},
    needsGesture: false,
    gestureHandler: null,

    _buildLoopedBuffer(ctx, fillSample, seconds) {
      const sr = ctx.sampleRate;
      const len = Math.floor(sr * (seconds || 5));
      const fadeLen = Math.min(Math.floor(sr * 0.12), Math.floor(len / 4));
      const raw = new Float32Array(len + fadeLen);
      for (let i = 0; i < raw.length; i++) raw[i] = fillSample(i);

      const audioBuf = ctx.createBuffer(1, len, sr);
      const out = audioBuf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        if (i < fadeLen) {
          const t = i / fadeLen;
          out[i] = raw[i] * t + raw[len + i] * (1 - t);
        } else {
          out[i] = raw[i];
        }
      }
      return audioBuf;
    },

    _ensureBuffers(ctx) {
      if (this.buffers && this.bufferSampleRate === ctx.sampleRate) return;
      this.bufferSampleRate = ctx.sampleRate;

      // 1. Warm Brown Noise (1/f^2 leaky integrator)
      let lastBrown = 0;
      const brown = this._buildLoopedBuffer(ctx, () => {
        const white = Math.random() * 2 - 1;
        lastBrown = (lastBrown + 0.02 * white) / 1.02;
        return Math.max(-0.95, Math.min(0.95, lastBrown * 3.2));
      });

      // 2. Smooth Pink Noise (Paul Kellet 7-tap approximation)
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      const pink = this._buildLoopedBuffer(ctx, () => {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        const sample = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
        b6 = white * 0.115926;
        return Math.max(-0.95, Math.min(0.95, sample));
      });

      // 3. Soft Rain droplet/patter texture
      let dropEnv = 0;
      const droplet = this._buildLoopedBuffer(ctx, () => {
        dropEnv *= 0.988;
        if (Math.random() < 0.0024) {
          dropEnv += (0.28 + Math.random() * 0.55) * (Math.random() < 0.5 ? 1 : -1);
        }
        const sprinkle = (Math.random() * 2 - 1) * 0.06;
        return Math.max(-0.95, Math.min(0.95, dropEnv * 0.45 + sprinkle));
      });

      this.buffers = { brown, pink, droplet };
    },

    /** Cache for buffers that only some channels need (built on first use). */
    _extraBuffers(ctx) {
      if (!this.extra || this.extraSampleRate !== ctx.sampleRate) {
        this.extra = {};
        this.extraSampleRate = ctx.sampleRate;
      }
      return this.extra;
    },

    /** Fireplace crackle: sparse noise clicks with occasional bursts and bigger pops. */
    _crackleBuffer(ctx) {
      const ex = this._extraBuffers(ctx);
      if (ex.crackle) return ex.crackle;
      const sr = ctx.sampleRate;
      let env = 0;
      let decay = 0.99;
      let burst = 0;
      ex.crackle = this._buildLoopedBuffer(ctx, () => {
        if (burst > 0) burst -= 1 / sr;
        else if (Math.random() < 0.35 / sr) burst = 0.3 + Math.random() * 0.8;
        const rate = burst > 0 ? 42 : 9; // crackles per second
        if (Math.random() < rate / sr) {
          const big = Math.random() < 0.12;
          env = (big ? 0.7 : 0.25) + Math.random() * (big ? 0.3 : 0.5);
          const tau = big ? 0.004 + Math.random() * 0.01 : 0.0004 + Math.random() * 0.0025;
          decay = Math.exp(-1 / (sr * tau));
        }
        env *= decay;
        return Math.max(-0.95, Math.min(0.95, (Math.random() * 2 - 1) * env));
      }, 7);
      return ex.crackle;
    },

    /** Babbling water: many tiny "bubble" resonances whose pitch rises, wrapped for a seamless loop. */
    _bubbleBuffer(ctx) {
      const ex = this._extraBuffers(ctx);
      if (ex.bubbles) return ex.bubbles;
      const sr = ctx.sampleRate;
      const secs = 6;
      const len = Math.floor(sr * secs);
      const buf = ctx.createBuffer(1, len, sr);
      const d = buf.getChannelData(0);
      let t = 0;
      while (t < secs) {
        t += Math.random() < 0.15 ? 0.05 + Math.random() * 0.12 : 0.004 + Math.random() * 0.03;
        const dur = 0.006 + Math.random() * 0.03;
        const f0 = 350 + Math.pow(Math.random(), 1.6) * 1500;
        const amp = 0.08 + Math.random() * 0.22;
        const start = Math.floor(t * sr);
        const n = Math.floor(dur * sr);
        let ph = 0;
        for (let k = 0; k < n; k++) {
          const x = k / n;
          ph += (2 * Math.PI * f0 * (1 + 1.8 * x)) / sr;
          d[(start + k) % len] += Math.sin(ph) * amp * Math.exp(-4 * x) * Math.min(1, k / (sr * 0.0015));
        }
      }
      let peak = 0;
      for (let i = 0; i < len; i++) peak = Math.max(peak, Math.abs(d[i]));
      if (peak > 0) {
        const g = 0.9 / peak;
        for (let i = 0; i < len; i++) d[i] *= g;
      }
      ex.bubbles = buf;
      return buf;
    },

    /** A small library of synthesized bird phrases: chirps, trills and two-note whistles. */
    _birdPhrases(ctx) {
      const ex = this._extraBuffers(ctx);
      if (ex.birds) return ex.birds;
      const sr = ctx.sampleRate;
      const list = [];
      for (let p = 0; p < 8; p++) {
        const type = p % 3;
        const notes = [];
        let t = 0.02;
        const base = 2000 + Math.random() * 2600;
        if (type === 0) {
          const n = 2 + Math.floor(Math.random() * 4);
          for (let i = 0; i < n; i++) {
            const dur = 0.05 + Math.random() * 0.09;
            const f0 = base * (0.9 + Math.random() * 0.25);
            notes.push({ t, dur, f0, f1: f0 * (Math.random() < 0.6 ? 1.35 + Math.random() * 0.4 : 0.7), amp: 0.6 + Math.random() * 0.4 });
            t += dur + 0.04 + Math.random() * 0.1;
          }
        } else if (type === 1) {
          const n = 6 + Math.floor(Math.random() * 8);
          const dur = 0.025 + Math.random() * 0.02;
          const f0 = base * 1.1;
          for (let i = 0; i < n; i++) {
            notes.push({ t, dur, f0: f0 * (1 - i * 0.012), f1: f0 * 0.82, amp: 0.45 + 0.4 * Math.sin((Math.PI * i) / n) });
            t += dur + 0.018;
          }
        } else {
          const f0 = base * 0.7;
          notes.push({ t, dur: 0.28 + Math.random() * 0.2, f0, f1: f0 * (1.1 + Math.random() * 0.3), amp: 0.7 });
          t += 0.5;
          notes.push({ t, dur: 0.22 + Math.random() * 0.15, f0: f0 * 1.2, f1: f0 * 0.95, amp: 0.55 });
          t += 0.3;
        }
        const len = Math.ceil((t + 0.1) * sr);
        const buf = ctx.createBuffer(1, len, sr);
        const d = buf.getChannelData(0);
        notes.forEach((nt) => {
          const s0 = Math.floor(nt.t * sr);
          const n = Math.floor(nt.dur * sr);
          let ph = 0;
          for (let k = 0; k < n && s0 + k < len; k++) {
            const x = k / n;
            const sm = x * x * (3 - 2 * x);
            const f = (nt.f0 + (nt.f1 - nt.f0) * sm) * (1 + 0.03 * Math.sin((2 * Math.PI * 28 * k) / sr));
            ph += (2 * Math.PI * f) / sr;
            const env = Math.pow(Math.sin(Math.PI * x), 1.4);
            d[s0 + k] += (Math.sin(ph) + 0.18 * Math.sin(2 * ph)) * env * nt.amp * 0.5;
          }
        });
        list.push(buf);
      }
      ex.birds = list;
      return list;
    },

    /** Three different distant thunder rolls (brown-noise rumbles with several swells). */
    _thunderBuffers(ctx) {
      const ex = this._extraBuffers(ctx);
      if (ex.thunder) return ex.thunder;
      const sr = ctx.sampleRate;
      const list = [];
      for (let v = 0; v < 3; v++) {
        const secs = 6 + Math.random() * 3;
        const len = Math.floor(sr * secs);
        const buf = ctx.createBuffer(1, len, sr);
        const d = buf.getChannelData(0);
        const bumps = [];
        let bt = 0.05;
        const nb = 3 + Math.floor(Math.random() * 4);
        for (let i = 0; i < nb; i++) {
          bumps.push({ t: bt, a: (i === 0 ? 0.6 : 0.35) + Math.random() * 0.5, dec: 0.5 + Math.random() * 1.6 });
          bt += 0.12 + Math.random() * 0.9;
        }
        let last = 0;
        let peak = 0;
        for (let i = 0; i < len; i++) {
          const time = i / sr;
          last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
          let env = 0;
          for (let j = 0; j < bumps.length; j++) {
            const bp = bumps[j];
            if (time < bp.t) continue;
            const dt = time - bp.t;
            env += bp.a * (dt < 0.06 ? dt / 0.06 : Math.exp(-(dt - 0.06) / bp.dec));
          }
          env *= Math.min(1, (secs - time) / 1.2);
          const val = last * env;
          d[i] = val;
          if (Math.abs(val) > peak) peak = Math.abs(val);
        }
        if (peak > 0) {
          const g = 0.95 / peak;
          for (let i = 0; i < len; i++) d[i] *= g;
        }
        list.push(buf);
      }
      ex.thunder = list;
      return list;
    },

    /**
     * Glass wind-chime strikes: five pentatonic pitches, each a bright fundamental with
     * inharmonic overtones that ring out at different speeds (like a small glass bell).
     */
    _chimeStrikes(ctx) {
      const ex = this._extraBuffers(ctx);
      if (ex.chimes) return ex.chimes;
      const sr = ctx.sampleRate;
      const pitches = [1568, 1760, 2093, 2349, 2637];
      const partials = [
        { r: 1, a: 1, dec: 2.1 },
        { r: 1.0012, a: 0.35, dec: 1.8 },  // a slightly detuned twin makes the ring shimmer
        { r: 2.32, a: 0.42, dec: 1.05 },
        { r: 4.25, a: 0.2, dec: 0.55 },
        { r: 6.63, a: 0.1, dec: 0.3 }
      ];
      const list = pitches.map((f0) => {
        const secs = 2.8;
        const len = Math.floor(sr * secs);
        const buf = ctx.createBuffer(1, len, sr);
        const d = buf.getChannelData(0);
        let peak = 0;
        for (let i = 0; i < len; i++) {
          const t = i / sr;
          let v = 0;
          for (let p = 0; p < partials.length; p++) {
            const pa = partials[p];
            v += Math.sin(2 * Math.PI * f0 * pa.r * t) * pa.a * Math.exp(-t / pa.dec);
          }
          // Soft 2 ms attack plus a tiny glassy tick at the strike
          v *= Math.min(1, t / 0.002);
          if (t < 0.004) v += (Math.random() * 2 - 1) * 0.25 * (1 - t / 0.004);
          v *= Math.min(1, (secs - t) / 0.3);
          d[i] = v;
          if (Math.abs(v) > peak) peak = Math.abs(v);
        }
        if (peak > 0) {
          const g = 0.9 / peak;
          for (let i = 0; i < len; i++) d[i] *= g;
        }
        return buf;
      });
      ex.chimes = list;
      return list;
    },

    /** Summer insects: a raspy cicada drone that swells and fades, plus cricket chirp trains. */
    _insectBuffers(ctx) {
      const ex = this._extraBuffers(ctx);
      if (ex.insects) return ex.insects;
      const sr = ctx.sampleRate;

      // Cicada: pulsed noise (110 pulses/s) under one slow swell per 10 s loop (both loop seamlessly)
      const cSecs = 10;
      const cLen = Math.floor(sr * cSecs);
      const cicada = ctx.createBuffer(1, cLen, sr);
      const cd = cicada.getChannelData(0);
      for (let i = 0; i < cLen; i++) {
        const t = i / sr;
        const pulse = Math.pow(0.5 + 0.5 * Math.sin(2 * Math.PI * 110 * t), 3);
        const swell = 0.2 + 0.8 * Math.pow(0.5 - 0.5 * Math.cos((2 * Math.PI * t) / cSecs), 2);
        cd[i] = (Math.random() * 2 - 1) * pulse * swell * 0.9;
      }

      // Crickets: a chirp of four short tone pulses every 0.6 s
      const kSecs = 6;
      const kLen = Math.floor(sr * kSecs);
      const cricket = ctx.createBuffer(1, kLen, sr);
      const kd = cricket.getChannelData(0);
      const f = 4400;
      for (let c = 0; c < kSecs / 0.6; c++) {
        for (let p = 0; p < 4; p++) {
          const start = Math.floor((c * 0.6 + 0.05 + p * 0.038) * sr);
          const n = Math.floor(0.016 * sr);
          for (let k = 0; k < n && start + k < kLen; k++) {
            const x = k / n;
            const env = Math.pow(Math.sin(Math.PI * x), 2);
            kd[start + k] += Math.sin((2 * Math.PI * f * (start + k)) / sr) * env * (p === 3 ? 0.35 : 0.5);
          }
        }
      }

      ex.insects = { cicada, cricket };
      return ex.insects;
    },

    /** A breath of wind sets the chimes going: one to four strikes close together. */
    _playChimes(ctx, entry) {
      const strikes = this._chimeStrikes(ctx);
      const n = 1 + Math.floor(Math.random() * Math.random() * 4.2);
      let when = ctx.currentTime + 0.02;
      const pan = Math.random() * 1.2 - 0.6;
      for (let i = 0; i < n; i++) {
        this._playOneShot(ctx, entry, strikes[Math.floor(Math.random() * strikes.length)], {
          when,
          rate: 0.985 + Math.random() * 0.03,
          gain: (i === 0 ? 0.45 : 0.22) + Math.random() * 0.25,
          pan: Math.max(-0.9, Math.min(0.9, pan + (Math.random() - 0.5) * 0.3)),
          cutoff: 9500
        });
        when += 0.09 + Math.random() * 0.32;
      }
    },

    /** One-shot voice routed into a channel's gain; cleans itself up when it ends. */
    _playOneShot(ctx, entry, buffer, opts) {
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.playbackRate.value = opts.rate || 1;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = opts.cutoff || 8000;
      lp.Q.value = 0.5;
      const g = ctx.createGain();
      g.gain.value = opts.gain || 0.5;
      src.connect(lp);
      lp.connect(g);
      let panner = null;
      if (typeof ctx.createStereoPanner === 'function') {
        panner = ctx.createStereoPanner();
        panner.pan.value = opts.pan || 0;
        g.connect(panner);
        panner.connect(entry.gain);
      } else {
        g.connect(entry.gain);
      }
      src.onended = () => {
        [src, lp, g, panner].forEach((n) => { if (n) { try { n.disconnect(); } catch (_) {} } });
      };
      src.start(opts.when || ctx.currentTime);
    },

    _playBird(ctx, entry) {
      const phrases = this._birdPhrases(ctx);
      const pick = () => phrases[Math.floor(Math.random() * phrases.length)];
      const now = ctx.currentTime + 0.02;
      const near = Math.random() < 0.6;
      this._playOneShot(ctx, entry, pick(), {
        when: now,
        rate: 0.88 + Math.random() * 0.3,
        gain: near ? 0.5 + Math.random() * 0.35 : 0.18 + Math.random() * 0.15,
        pan: Math.random() * 1.6 - 0.8,
        cutoff: near ? 9000 : 3200
      });
      if (Math.random() < 0.3) {
        // Another bird answers from further away
        this._playOneShot(ctx, entry, pick(), {
          when: now + 0.4 + Math.random() * 0.8,
          rate: 0.9 + Math.random() * 0.25,
          gain: 0.15 + Math.random() * 0.2,
          pan: Math.random() * 1.6 - 0.8,
          cutoff: 4000
        });
      }
    },

    _playThunder(ctx, entry) {
      const rolls = this._thunderBuffers(ctx);
      this._playOneShot(ctx, entry, rolls[Math.floor(Math.random() * rolls.length)], {
        rate: 0.75 + Math.random() * 0.35,
        gain: 0.5 + Math.random() * 0.5,
        pan: Math.random() * 1.2 - 0.6,
        cutoff: 180 + Math.random() * 500
      });
    },

    /** Birds, chimes and thunder are event based: schedule the next call at a natural, random interval. */
    _schedule(ctx, id, entry, first) {
      clearTimeout(entry.schedTimer);
      let delay;
      if (id === 'birds') delay = first ? 0.4 : 0.7 + Math.random() * 3.2;
      else if (id === 'chimes') delay = first ? 0.5 : 1.6 + Math.random() * 5.5;
      else delay = first ? 1.5 : 10 + Math.random() * 22;
      entry.schedTimer = setTimeout(() => {
        entry.schedTimer = null;
        if (this.channels[id] !== entry || entry.stopTimer) return;
        try {
          if (id === 'birds') this._playBird(ctx, entry);
          else if (id === 'chimes') this._playChimes(ctx, entry);
          else this._playThunder(ctx, entry);
        } catch (e) {
          console.warn('Ambient event failed:', e);
        }
        this._schedule(ctx, id, entry, false);
      }, delay * 1000);
    },

    _startChannel(ctx, id) {
      const existing = this.channels[id];
      if (existing) {
        if (existing.stopTimer) {
          clearTimeout(existing.stopTimer);
          existing.stopTimer = null;
          if (AMBIENT_EVENT_CHANNELS[id] && !existing.schedTimer) {
            this._schedule(ctx, id, existing, false);
          }
        }
        return existing;
      }

      if (!this.masterGain) {
        this.masterGain = ctx.createGain();
        this.masterGain.gain.value = 1;
        this.masterGain.connect(ctx.destination);
      }

      const chGain = ctx.createGain();
      chGain.gain.setValueAtTime(0, ctx.currentTime);
      chGain.connect(this.masterGain);

      const stoppers = [];
      const allNodes = [chGain];

      if (id === 'brown') {
        const src = ctx.createBufferSource();
        src.buffer = this.buffers.brown;
        src.loop = true;

        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 260;
        lp.Q.value = 0.7;

        const shelf = ctx.createBiquadFilter();
        shelf.type = 'lowshelf';
        shelf.frequency.value = 85;
        shelf.gain.value = 4;

        src.connect(lp);
        lp.connect(shelf);
        shelf.connect(chGain);
        src.start();
        stoppers.push(src);
        allNodes.push(src, lp, shelf);
      } else if (id === 'rain') {
        const srcBase = ctx.createBufferSource();
        srcBase.buffer = this.buffers.pink;
        srcBase.loop = true;

        const bpBase = ctx.createBiquadFilter();
        bpBase.type = 'bandpass';
        bpBase.frequency.value = 1050;
        bpBase.Q.value = 0.55;

        const lpAir = ctx.createBiquadFilter();
        lpAir.type = 'lowpass';
        lpAir.frequency.value = 3400;

        const baseGain = ctx.createGain();
        baseGain.gain.value = 0.52;

        srcBase.connect(bpBase);
        bpBase.connect(lpAir);
        lpAir.connect(baseGain);
        baseGain.connect(chGain);
        srcBase.start();

        const srcDrop = ctx.createBufferSource();
        srcDrop.buffer = this.buffers.droplet;
        srcDrop.loop = true;

        const bpDrop = ctx.createBiquadFilter();
        bpDrop.type = 'bandpass';
        bpDrop.frequency.value = 2500;
        bpDrop.Q.value = 1.2;

        const dropGain = ctx.createGain();
        dropGain.gain.value = 0.34;

        const lfo = ctx.createOscillator();
        lfo.type = 'sine';
        lfo.frequency.value = 0.19;
        const lfoDepth = ctx.createGain();
        lfoDepth.gain.value = 0.08;
        lfo.connect(lfoDepth);
        lfoDepth.connect(dropGain.gain);

        srcDrop.connect(bpDrop);
        bpDrop.connect(dropGain);
        dropGain.connect(chGain);
        srcDrop.start();
        lfo.start();

        stoppers.push(srcBase, srcDrop, lfo);
        allNodes.push(srcBase, bpBase, lpAir, baseGain, srcDrop, bpDrop, dropGain, lfo, lfoDepth);
      } else if (id === 'waves') {
        const srcPink = ctx.createBufferSource();
        srcPink.buffer = this.buffers.pink;
        srcPink.loop = true;

        const srcBrown = ctx.createBufferSource();
        srcBrown.buffer = this.buffers.brown;
        srcBrown.loop = true;

        const pinkMix = ctx.createGain();
        pinkMix.gain.value = 0.45;
        const brownMix = ctx.createGain();
        brownMix.gain.value = 0.65;

        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 230;
        lp.Q.value = 0.65;

        const swellGain = ctx.createGain();
        swellGain.gain.value = 0.34;

        srcPink.connect(pinkMix);
        pinkMix.connect(lp);
        srcBrown.connect(brownMix);
        brownMix.connect(lp);
        lp.connect(swellGain);
        swellGain.connect(chGain);

        const lfo1 = ctx.createOscillator();
        lfo1.type = 'sine';
        lfo1.frequency.value = 0.11;
        const lfo1Freq = ctx.createGain();
        lfo1Freq.gain.value = 175;
        const lfo1Amp = ctx.createGain();
        lfo1Amp.gain.value = 0.22;
        lfo1.connect(lfo1Freq);
        lfo1Freq.connect(lp.frequency);
        lfo1.connect(lfo1Amp);
        lfo1Amp.connect(swellGain.gain);

        const lfo2 = ctx.createOscillator();
        lfo2.type = 'sine';
        lfo2.frequency.value = 0.043;
        const lfo2Freq = ctx.createGain();
        lfo2Freq.gain.value = 60;
        const lfo2Amp = ctx.createGain();
        lfo2Amp.gain.value = 0.07;
        lfo2.connect(lfo2Freq);
        lfo2Freq.connect(lp.frequency);
        lfo2.connect(lfo2Amp);
        lfo2Amp.connect(swellGain.gain);

        srcPink.start();
        srcBrown.start();
        lfo1.start();
        lfo2.start();

        stoppers.push(srcPink, srcBrown, lfo1, lfo2);
        allNodes.push(
          srcPink, srcBrown, pinkMix, brownMix, lp, swellGain,
          lfo1, lfo1Freq, lfo1Amp, lfo2, lfo2Freq, lfo2Amp
        );
      } else {
        // Small graph-building helpers for the newer channels
        const loopSrc = (buffer, offset, rate) => {
          const s = ctx.createBufferSource();
          s.buffer = buffer;
          s.loop = true;
          if (rate) s.playbackRate.value = rate;
          s.start(0, offset || 0);
          stoppers.push(s);
          allNodes.push(s);
          return s;
        };
        const filter = (type, freq, q) => {
          const f = ctx.createBiquadFilter();
          f.type = type;
          f.frequency.value = freq;
          f.Q.value = q;
          allNodes.push(f);
          return f;
        };
        const gainNode = (value) => {
          const g = ctx.createGain();
          g.gain.value = value;
          allNodes.push(g);
          return g;
        };
        const lfoTo = (param, freq, depth) => {
          const o = ctx.createOscillator();
          o.type = 'sine';
          o.frequency.value = freq;
          const d = gainNode(depth);
          o.connect(d);
          d.connect(param);
          o.start();
          stoppers.push(o);
          allNodes.push(o);
        };
        const chain = (nodes) => {
          for (let i = 0; i < nodes.length - 1; i++) nodes[i].connect(nodes[i + 1]);
          nodes[nodes.length - 1].connect(chGain);
        };

        if (id === 'fire') {
          const roarGain = gainNode(0.5);
          chain([loopSrc(this.buffers.brown, 0), filter('lowpass', 520, 0.5), roarGain]);
          lfoTo(roarGain.gain, 0.23, 0.16);
          chain([loopSrc(this.buffers.pink, 1.7), filter('bandpass', 2600, 0.8), gainNode(0.05)]);
          chain([loopSrc(this._crackleBuffer(ctx), 0), filter('highpass', 750, 0.6), filter('lowpass', 7000, 0.5), gainNode(0.6)]);
        } else if (id === 'wind') {
          const bp = filter('bandpass', 480, 0.8);
          const gust = gainNode(0.6);
          chain([loopSrc(this.buffers.pink, 0), bp, filter('lowpass', 1600, 0.5), gust]);
          lfoTo(bp.frequency, 0.05, 260);
          lfoTo(bp.frequency, 0.13, 110);
          lfoTo(gust.gain, 0.083, 0.28);
          lfoTo(gust.gain, 0.031, 0.12);
          const whistle = filter('bandpass', 1100, 7);
          chain([loopSrc(this.buffers.pink, 2.3), whistle, gainNode(0.3)]);
          lfoTo(whistle.frequency, 0.07, 380);
        } else if (id === 'stream') {
          const bed = gainNode(0.32);
          chain([loopSrc(this.buffers.pink, 0.9), filter('highpass', 350, 0.6), filter('lowpass', 4200, 0.5), bed]);
          lfoTo(bed.gain, 0.4, 0.08);
          const bubbles = this._bubbleBuffer(ctx);
          chain([loopSrc(bubbles, 0), filter('bandpass', 1100, 0.45), gainNode(0.55)]);
          chain([loopSrc(bubbles, 2.1, 0.83), filter('bandpass', 900, 0.5), gainNode(0.35)]);
        } else if (id === 'birds') {
          // Faint leafy air bed; the birds themselves are scheduled one-shots
          chain([loopSrc(this.buffers.pink, 3.1), filter('highpass', 1800, 0.5), gainNode(0.025)]);
          this._birdPhrases(ctx);
        } else if (id === 'thunder') {
          // Very low, distant rumble bed between the scheduled thunder rolls
          chain([loopSrc(this.buffers.brown, 2.4), filter('lowpass', 120, 0.5), gainNode(0.14)]);
          this._thunderBuffers(ctx);
        } else if (id === 'chimes') {
          // A faint breeze under the scheduled glass strikes
          const breeze = gainNode(0.035);
          chain([loopSrc(this.buffers.pink, 1.3), filter('bandpass', 700, 0.7), breeze]);
          lfoTo(breeze.gain, 0.09, 0.02);
          this._chimeStrikes(ctx);
        } else if (id === 'insects') {
          const bugs = this._insectBuffers(ctx);
          chain([loopSrc(bugs.cicada, 0), filter('bandpass', 5200, 2.2), filter('lowpass', 7500, 0.5), gainNode(0.5)]);
          chain([loopSrc(bugs.cicada, 4.3, 0.93), filter('bandpass', 4100, 2.5), filter('lowpass', 7000, 0.5), gainNode(0.3)]);
          chain([loopSrc(bugs.cricket, 0), filter('bandpass', 4400, 4), gainNode(0.32)]);
          chain([loopSrc(bugs.cricket, 2.2, 0.91), filter('bandpass', 4000, 4), gainNode(0.2)]);
        }
      }

      const entry = { gain: chGain, stoppers, allNodes, stopTimer: null, schedTimer: null };
      this.channels[id] = entry;
      if (AMBIENT_EVENT_CHANNELS[id]) this._schedule(ctx, id, entry, true);
      return entry;
    },

    _stopChannel(id) {
      const entry = this.channels[id];
      if (!entry || !sound.ctx) return;
      if (entry.stopTimer) clearTimeout(entry.stopTimer);
      clearTimeout(entry.schedTimer);
      entry.schedTimer = null;
      entry.gain.gain.setTargetAtTime(0, sound.ctx.currentTime, 0.04);
      entry.stopTimer = setTimeout(() => {
        entry.stoppers.forEach((n) => { try { n.stop(); } catch (_) {} });
        entry.allNodes.forEach((n) => { try { n.disconnect(); } catch (_) {} });
        if (this.channels[id] === entry) delete this.channels[id];
      }, 240);
    },

    _clearGestureListener() {
      if (!this.gestureHandler) return;
      document.removeEventListener('pointerdown', this.gestureHandler, true);
      document.removeEventListener('keydown', this.gestureHandler, true);
      this.gestureHandler = null;
    },

    _waitForGesture() {
      if (this.gestureHandler) return;
      this.gestureHandler = () => {
        this._clearGestureListener();
        this.sync(true);
      };
      document.addEventListener('pointerdown', this.gestureHandler, { capture: true, once: true });
      document.addEventListener('keydown', this.gestureHandler, { capture: true, once: true });
    },

    targetGain(id) {
      const cfg = settings && settings.ambient && settings.ambient[id];
      if (!cfg || cfg.muted || cfg.volume <= 0) return 0;
      return Math.pow(cfg.volume, 1.35) * (AMBIENT_MAX_GAIN[id] || 0.6);
    },

    anyWantPlaying() {
      return AMBIENT_CHANNELS.some((ch) => this.targetGain(ch) > 0);
    },

    sync(fromUserGesture) {
      const anyActive = this.anyWantPlaying();
      if (!anyActive) {
        this.needsGesture = false;
        this._clearGestureListener();
        AMBIENT_CHANNELS.forEach((ch) => this._stopChannel(ch));
        syncAmbientUI();
        return;
      }

      if (!fromUserGesture && (!sound.ctx || sound.ctx.state !== 'running')) {
        this.needsGesture = true;
        this._waitForGesture();
        syncAmbientUI();
        return;
      }

      const ctx = sound.unlock();
      if (!ctx) {
        syncAmbientUI();
        return;
      }
      this.needsGesture = false;
      this._clearGestureListener();
      this._ensureBuffers(ctx);

      const now = ctx.currentTime;
      AMBIENT_CHANNELS.forEach((ch) => {
        const target = this.targetGain(ch);
        if (target > 0) {
          const entry = this._startChannel(ctx, ch);
          entry.gain.gain.setTargetAtTime(target, now, 0.06);
        } else {
          this._stopChannel(ch);
        }
      });

      syncAmbientUI();
    }
  };

  /* ------------------------------------------------------------------------
     4c. WEATHER PARTICLE OVERLAY (<canvas id="weatherCanvas">)
     Lightweight, pointer-events: none atmospheric overlay behind the UI.
     ------------------------------------------------------------------------ */

  const weatherOverlay = {
    canvas: null,
    ctx: null,
    effect: 'none',
    particles: [],
    rafId: null,
    lastTime: 0,
    w: 0,
    h: 0,
    dpr: 1,

    init(canvasEl) {
      if (!canvasEl || !canvasEl.getContext) return;
      this.canvas = canvasEl;
      this.ctx = canvasEl.getContext('2d');
      this.resize();
      window.addEventListener('resize', () => this.resize());
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
          this._stopLoop();
        } else if (this.effect !== 'none') {
          this._startLoop();
        }
      });
    },

    resize() {
      if (!this.canvas) return;
      this.dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      this.w = window.innerWidth || document.documentElement.clientWidth || 1280;
      this.h = window.innerHeight || document.documentElement.clientHeight || 720;
      this.canvas.width = Math.max(1, Math.floor(this.w * this.dpr));
      this.canvas.height = Math.max(1, Math.floor(this.h * this.dpr));
      if (this.ctx) this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    },

    _stopLoop() {
      if (this.rafId) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
    },

    _startLoop() {
      if (this.rafId || this.effect === 'none' || document.hidden || !this.ctx) return;
      this.lastTime = performance.now();
      const step = (now) => {
        if (this.effect === 'none' || document.hidden) {
          this.rafId = null;
          return;
        }
        const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
        this.lastTime = now;
        this._frame(dt, now / 1000);
        this.rafId = requestAnimationFrame(step);
      };
      this.rafId = requestAnimationFrame(step);
    },

    _spawnParticles(effect) {
      const w = this.w || 1280;
      const h = this.h || 720;
      const list = [];

      if (effect === 'rain') {
        for (let i = 0; i < 72; i++) {
          list.push({
            x: Math.random() * (w + 120) - 60,
            y: Math.random() * h,
            len: 12 + Math.random() * 14,
            vy: 480 + Math.random() * 280,
            vx: 65 + Math.random() * 35,
            width: 0.9 + Math.random() * 0.7,
            alpha: 0.14 + Math.random() * 0.24
          });
        }
      } else if (effect === 'snow') {
        for (let i = 0; i < 55; i++) {
          list.push({
            x: Math.random() * w,
            y: Math.random() * h,
            r: 1.3 + Math.random() * 2.3,
            vy: 26 + Math.random() * 38,
            vx: -8 + Math.random() * 16,
            phase: Math.random() * Math.PI * 2,
            swayAmp: 10 + Math.random() * 16,
            swaySpeed: 0.7 + Math.random() * 0.9,
            alpha: 0.32 + Math.random() * 0.48
          });
        }
      } else if (effect === 'fireflies') {
        for (let i = 0; i < 32; i++) {
          list.push({
            x: Math.random() * w,
            y: Math.random() * h,
            r: 1.5 + Math.random() * 1.6,
            vx: -14 + Math.random() * 28,
            vy: -12 + Math.random() * 24,
            phase: Math.random() * Math.PI * 2,
            pulseSpeed: 1.0 + Math.random() * 1.4,
            turnPhase: Math.random() * Math.PI * 2
          });
        }
      } else if (effect === 'sakura') {
        const tints = ['#fbcfe8', '#f9a8d4', '#fda4af'];
        for (let i = 0; i < 36; i++) {
          list.push({
            x: Math.random() * w,
            y: Math.random() * h,
            size: 5 + Math.random() * 4.5,
            vy: 36 + Math.random() * 34,
            vx: 14 + Math.random() * 24,
            angle: Math.random() * Math.PI * 2,
            spin: (Math.random() - 0.5) * 1.8,
            phase: Math.random() * Math.PI * 2,
            flipPhase: Math.random() * Math.PI * 2,
            flipSpeed: 1.4 + Math.random() * 1.4,
            alpha: 0.42 + Math.random() * 0.36,
            color: tints[i % tints.length]
          });
        }
      } else if (effect === 'leaves') {
        // Summer leaves carried on a steady breeze, each with a darker midrib
        const greens = [['#8fbf5a', '#5f8f3a'], ['#a9cf6b', '#6f9a3f'], ['#cfd77a', '#8f9a45'], ['#e0b45c', '#a77a33']];
        for (let i = 0; i < 26; i++) {
          const g = greens[i % greens.length];
          list.push({
            x: Math.random() * w,
            y: Math.random() * h,
            size: 6 + Math.random() * 6,
            vy: 28 + Math.random() * 30,
            vx: 46 + Math.random() * 46,
            angle: Math.random() * Math.PI * 2,
            spin: (Math.random() - 0.5) * 2.2,
            phase: Math.random() * Math.PI * 2,
            flipPhase: Math.random() * Math.PI * 2,
            flipSpeed: 1.2 + Math.random() * 1.6,
            alpha: 0.55 + Math.random() * 0.35,
            color: g[0],
            vein: g[1]
          });
        }
      }
      this.particles = list;
    },

    _frame(dt, tSec) {
      const ctx = this.ctx;
      const w = this.w;
      const h = this.h;
      const list = this.particles;
      ctx.clearRect(0, 0, w, h);

      if (this.effect === 'rain') {
        ctx.lineCap = 'round';
        for (let i = 0; i < list.length; i++) {
          const p = list[i];
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          if (p.y > h + 30) {
            p.y = -20 - Math.random() * 40;
            p.x = Math.random() * (w + 100) - 80;
          } else if (p.x > w + 40) {
            p.x = -20;
          }
          const dx = (p.vx / p.vy) * p.len;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x + dx, p.y + p.len);
          ctx.lineWidth = p.width;
          ctx.strokeStyle = 'rgba(205, 226, 255, ' + p.alpha + ')';
          ctx.stroke();
        }
      } else if (this.effect === 'snow') {
        for (let i = 0; i < list.length; i++) {
          const p = list[i];
          const sway = Math.sin(tSec * p.swaySpeed + p.phase) * p.swayAmp;
          p.x += (p.vx + sway) * dt;
          p.y += p.vy * dt;
          if (p.y > h + 10) {
            p.y = -10;
            p.x = Math.random() * w;
          }
          if (p.x < -10) p.x = w + 10;
          else if (p.x > w + 10) p.x = -10;

          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(255, 255, 255, ' + p.alpha + ')';
          ctx.fill();
        }
      } else if (this.effect === 'fireflies') {
        for (let i = 0; i < list.length; i++) {
          const p = list[i];
          p.vx += Math.cos(tSec * 0.6 + p.turnPhase) * 8 * dt;
          p.vy += Math.sin(tSec * 0.5 + p.phase) * 8 * dt;
          // Damp slightly so wandering fireflies stay gentle
          p.vx *= 0.99;
          p.vy *= 0.99;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          if (p.x < -20) p.x = w + 20;
          else if (p.x > w + 20) p.x = -20;
          if (p.y < -20) p.y = h + 20;
          else if (p.y > h + 20) p.y = -20;

          const glow = 0.2 + 0.8 * (0.5 + 0.5 * Math.sin(tSec * p.pulseSpeed + p.phase));
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r * 3.8, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(253, 224, 71, ' + (glow * 0.16).toFixed(3) + ')';
          ctx.fill();

          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(254, 249, 195, ' + (glow * 0.88).toFixed(3) + ')';
          ctx.fill();
        }
      } else if (this.effect === 'sakura') {
        for (let i = 0; i < list.length; i++) {
          const p = list[i];
          const sway = Math.sin(tSec * 1.1 + p.phase) * 18;
          p.x += (p.vx + sway) * dt;
          p.y += p.vy * dt;
          p.angle += p.spin * dt;
          p.flipPhase += p.flipSpeed * dt;

          if (p.y > h + 18) {
            p.y = -18;
            p.x = Math.random() * w;
          }
          if (p.x > w + 18) p.x = -18;
          else if (p.x < -18) p.x = w + 18;

          const s = p.size;
          const flipScale = 0.55 + 0.45 * Math.cos(p.flipPhase);
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.angle);
          ctx.scale(1, flipScale);
          ctx.globalAlpha = p.alpha;
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.moveTo(0, -s);
          ctx.bezierCurveTo(s * 0.9, -s * 0.55, s * 0.85, s * 0.65, 0, s);
          ctx.bezierCurveTo(-s * 0.85, s * 0.65, -s * 0.9, -s * 0.55, 0, -s);
          ctx.fill();
          ctx.restore();
        }
      } else if (this.effect === 'leaves') {
        ctx.lineCap = 'round';
        for (let i = 0; i < list.length; i++) {
          const p = list[i];
          // Gusts: the whole field speeds up and slows down together
          const gust = 0.75 + 0.45 * Math.sin(tSec * 0.35 + p.phase * 0.15);
          const sway = Math.sin(tSec * 1.3 + p.phase) * 22;
          p.x += (p.vx * gust + sway) * dt;
          p.y += (p.vy + Math.cos(tSec * 0.9 + p.phase) * 14) * dt;
          p.angle += p.spin * dt;
          p.flipPhase += p.flipSpeed * dt;

          if (p.y > h + 24) {
            p.y = -24;
            p.x = Math.random() * w * 0.8 - w * 0.1;
          }
          if (p.x > w + 24) {
            p.x = -24;
            p.y = Math.random() * h * 0.7;
          }

          const s = p.size;
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.angle);
          ctx.scale(0.35 + 0.65 * Math.abs(Math.cos(p.flipPhase)), 1);
          ctx.globalAlpha = p.alpha;
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.moveTo(0, -s);
          ctx.quadraticCurveTo(s * 0.7, -s * 0.15, 0, s);
          ctx.quadraticCurveTo(-s * 0.7, -s * 0.15, 0, -s);
          ctx.fill();
          ctx.strokeStyle = p.vein;
          ctx.lineWidth = Math.max(0.8, s * 0.09);
          ctx.beginPath();
          ctx.moveTo(0, -s * 0.8);
          ctx.lineTo(0, s * 1.15);
          ctx.stroke();
          ctx.restore();
        }
      }
    },

    setEffect(nextEffect) {
      if (!WEATHER_EFFECTS[nextEffect]) nextEffect = 'none';
      if (nextEffect === this.effect && (nextEffect === 'none' || this.rafId)) return;
      this.effect = nextEffect;
      this._stopLoop();
      if (this.ctx) this.ctx.clearRect(0, 0, this.w, this.h);
      if (nextEffect === 'none') {
        this.particles = [];
        return;
      }
      this.resize();
      this._spawnParticles(nextEffect);
      this._startLoop();
    }
  };

  /* ------------------------------------------------------------------------
     5. DESKTOP NOTIFICATIONS (optional, off by default)
     ------------------------------------------------------------------------ */

  /** Ask for permission. Resolves to true if notifications are allowed. */
  function requestNotificationPermission() {
    if (!('Notification' in window)) {
      toast('Notifications are not supported in this browser');
      return Promise.resolve(false);
    }
    if (Notification.permission === 'granted') return Promise.resolve(true);
    if (Notification.permission === 'denied') {
      toast('Notifications are blocked in your browser settings');
      return Promise.resolve(false);
    }
    return Notification.requestPermission().then((p) => {
      if (p !== 'granted') toast('Notification permission was not granted');
      return p === 'granted';
    }).catch(() => false);
  }

  /** Show a notification, but only while the tab is hidden (otherwise the chime is enough). */
  function notify(title, body) {
    if (!settings.notifications || !('Notification' in window)) return;
    if (Notification.permission !== 'granted' || !document.hidden) return;
    try {
      const n = new Notification(title, { body: body, silent: true });
      n.onclick = () => { window.focus(); n.close(); };
    } catch (e) {
      console.warn('Notification failed:', e);
    }
  }

  /* ------------------------------------------------------------------------
     6. TIMER STYLES (renderer registry)
     Each key in TIMER_STYLES defines one selectable timer appearance.
     To add a new style later, add a single entry to this object:
       label           Name shown below the preview card in Settings
       showProgressBar (optional) true to show the thin bar beneath the stage
       preview()       Returns HTML string or DOM Node for the Settings card
       mount(el)       Builds DOM inside #timerStage and returns a state object
       update(st, d)   Updates DOM from d = { text, minutes, seconds, progress,
                       remaining, remainingMs, totalMs, mode, modeLabel,
                       running, idle }
       unmount(st, el) (optional) Extra cleanup before switching away
     ------------------------------------------------------------------------ */

  /** 5×7 (and 1×7 colon) bitmap glyphs shared by the Dot Matrix timer and its preview. */
  const DOT_FONT = {
    '0': ['01110', '10001', '10011', '10101', '11001', '10001', '01110'],
    '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
    '2': ['01110', '10001', '00001', '00110', '01000', '10000', '11111'],
    '3': ['01110', '10001', '00001', '00110', '00001', '10001', '01110'],
    '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
    '5': ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
    '6': ['00110', '01000', '10000', '11110', '10001', '10001', '01110'],
    '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
    '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
    '9': ['01110', '10001', '10001', '01111', '00001', '00010', '01100'],
    ':': ['0', '0', '1', '0', '1', '0', '0']
  };

  /** Build a tiny SVG preview of a string using DOT_FONT. */
  function dotMatrixPreviewSvg(str) {
    const step = 4;
    let x = 0;
    let circles = '';
    for (let i = 0; i < str.length; i++) {
      const ch = str[i];
      const glyph = DOT_FONT[ch] || DOT_FONT['0'];
      const cols = glyph[0].length;
      const isColon = ch === ':';
      for (let r = 0; r < 7; r++) {
        for (let c = 0; c < cols; c++) {
          if (glyph[r][c] === '1') {
            const fill = isColon ? 'var(--accent)' : '#ffffff';
            circles += '<circle cx="' + ((x + c) * step + 2) + '" cy="' + (r * step + 2) + '" r="1.45" fill="' + fill + '"/>';
          }
        }
      }
      x += cols + 1.5;
    }
    const width = Math.max(10, Math.round((x - 1.5) * step + 1));
    return '<svg viewBox="0 0 ' + width + ' ' + (7 * step) + '">' + circles + '</svg>';
  }

  /** Helper for Flip Clock: creates one split-flap card element and its refs. */
  function createFlipCard() {
    const card = document.createElement('div');
    card.className = 'flip-card';
    card.innerHTML =
      '<span class="flip-sizer">00</span>' +
      '<div class="flip-half flip-top"><span class="flip-val">00</span></div>' +
      '<div class="flip-half flip-bottom"><span class="flip-val">00</span></div>' +
      '<div class="flip-half flip-flap-top"><span class="flip-val">00</span></div>' +
      '<div class="flip-half flip-flap-bottom"><span class="flip-val">00</span></div>' +
      '<div class="flip-seam"></div>';
    return {
      card,
      sizer: card.querySelector('.flip-sizer'),
      top: card.querySelector('.flip-top .flip-val'),
      bottom: card.querySelector('.flip-bottom .flip-val'),
      flapTop: card.querySelector('.flip-flap-top .flip-val'),
      flapBottom: card.querySelector('.flip-flap-bottom .flip-val'),
      value: null,
      doneId: null
    };
  }

  /** Helper for Flip Clock: updates one card and triggers the split-flap animation. */
  function updateFlipCard(cs, nextVal) {
    if (cs.value === nextVal) return;
    clearTimeout(cs.doneId);

    const noAnim = cs.value === null ||
      (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

    if (noAnim) {
      cs.sizer.textContent = nextVal;
      cs.top.textContent = nextVal;
      cs.bottom.textContent = nextVal;
      cs.flapTop.textContent = nextVal;
      cs.flapBottom.textContent = nextVal;
      cs.card.classList.remove('is-flipping');
      cs.value = nextVal;
      return;
    }

    const prev = cs.value;
    cs.sizer.textContent = nextVal;
    cs.top.textContent = nextVal;
    cs.bottom.textContent = prev;
    cs.flapTop.textContent = prev;
    cs.flapBottom.textContent = nextVal;
    cs.card.classList.remove('is-flipping');
    void cs.card.offsetWidth; // restart CSS animation cleanly
    cs.card.classList.add('is-flipping');
    cs.value = nextVal;

    cs.doneId = setTimeout(() => {
      cs.bottom.textContent = nextVal;
      cs.card.classList.remove('is-flipping');
    }, 460);
  }

  /** Build structured minute/separator/second spans for typographic contrast (100% / 52% / 65%). */
  function createSplitTimeNodes(container) {
    const min = document.createElement('span');
    min.className = 't-min';
    const sep = document.createElement('span');
    sep.className = 't-sep';
    sep.textContent = ':';
    const sec = document.createElement('span');
    sec.className = 't-sec';
    container.append(min, sep, sec);
    return { min, sep, sec };
  }

  function updateSplitTimeNodes(container, nodes, d) {
    nodes.min.textContent = d.minutes;
    nodes.sec.textContent = d.seconds;
    container.classList.toggle('is-long-time', String(d.minutes).length >= 3);
  }

  const TIMER_STYLES = {
    default: {
      label: 'Default',
      showProgressBar: true,
      preview() {
        return '<div class="sp-digits">25:00<i></i></div>';
      },
      mount(el) {
        const digits = document.createElement('div');
        digits.className = 'ts-digits';
        const timeNodes = createSplitTimeNodes(digits);
        el.appendChild(digits);
        return { digits, timeNodes, lastText: '' };
      },
      update(st, d) {
        if (d.text !== st.lastText) {
          updateSplitTimeNodes(st.digits, st.timeNodes, d);
          st.lastText = d.text;
        }
      }
    },

    flip: {
      label: 'Flip Clock',
      preview() {
        return '<div class="sp-flip"><div class="sp-flip-card">25</div><span class="sp-flip-sep">:</span><div class="sp-flip-card">00</div></div>';
      },
      mount(el) {
        const wrap = document.createElement('div');
        wrap.className = 'ts-flip';
        const min = createFlipCard();
        const sep = document.createElement('div');
        sep.className = 'flip-sep';
        sep.setAttribute('aria-hidden', 'true');
        sep.textContent = ':';
        const sec = createFlipCard();
        wrap.append(min.card, sep, sec.card);
        el.appendChild(wrap);
        return { min, sec };
      },
      update(st, d) {
        updateFlipCard(st.min, d.minutes);
        updateFlipCard(st.sec, d.seconds);
      },
      unmount(st) {
        if (!st) return;
        clearTimeout(st.min.doneId);
        clearTimeout(st.sec.doneId);
      }
    },

    bar: {
      label: 'Progress Bar',
      preview() {
        return '<div class="sp-bar"><span>25:00</span><div class="sp-bar-track"><div class="sp-bar-fill"></div></div></div>';
      },
      mount(el) {
        el.innerHTML =
          '<div class="ts-bar">' +
            '<div class="ts-bar-time"></div>' +
            '<div class="ts-bar-track">' +
              '<div class="ts-bar-fill"></div>' +
              '<div class="ts-bar-ticks" aria-hidden="true"><span></span><span></span><span></span></div>' +
            '</div>' +
            '<div class="ts-bar-meta"><span class="ts-bar-pct"></span><span class="ts-bar-total"></span></div>' +
          '</div>';
        const time = el.querySelector('.ts-bar-time');
        return {
          time,
          timeNodes: createSplitTimeNodes(time),
          fill: el.querySelector('.ts-bar-fill'),
          pct: el.querySelector('.ts-bar-pct'),
          total: el.querySelector('.ts-bar-total'),
          lastText: ''
        };
      },
      update(st, d) {
        if (d.text !== st.lastText) {
          updateSplitTimeNodes(st.time, st.timeNodes, d);
          st.lastText = d.text;
        }
        st.fill.style.width = (d.progress * 100).toFixed(2) + '%';
        if (d.mode === 'flow') {
          st.pct.textContent = 'Flow stopwatch';
          st.total.textContent = d.text + ' elapsed';
        } else {
          st.pct.textContent = Math.round(d.progress * 100) + '% elapsed';
          st.total.textContent = d.text + ' left · ' + Math.round(d.totalMs / 60000) + 'm';
        }
      }
    },

    gauge: {
      label: 'Gauge',
      preview() {
        return '<div class="sp-gauge">' +
          '<svg viewBox="0 0 40 40">' +
            '<circle cx="20" cy="20" r="16" fill="none" stroke="rgba(255,255,255,0.14)" stroke-width="3"/>' +
            '<circle cx="20" cy="20" r="16" fill="none" stroke="var(--accent)" stroke-width="3" stroke-linecap="round" stroke-dasharray="100.5" stroke-dashoffset="28" transform="rotate(-90 20 20)"/>' +
          '</svg>' +
          '<span>25:00</span>' +
        '</div>';
      },
      mount(el) {
        const radius = 112;
        const circumference = 2 * Math.PI * radius;
        let ticks = '';
        for (let i = 0; i < 60; i++) {
          const a = (i / 60) * Math.PI * 2 - Math.PI / 2;
          const major = i % 5 === 0;
          const r1 = major ? 125 : 129;
          const r2 = 135;
          ticks += '<line class="ts-gauge-tick' + (major ? ' major' : '') + '" x1="' + (140 + Math.cos(a) * r1).toFixed(2) +
            '" y1="' + (140 + Math.sin(a) * r1).toFixed(2) + '" x2="' + (140 + Math.cos(a) * r2).toFixed(2) +
            '" y2="' + (140 + Math.sin(a) * r2).toFixed(2) + '"/>';
        }
        el.innerHTML =
          '<div class="ts-gauge">' +
            '<svg class="ts-gauge-svg" viewBox="0 0 280 280" aria-hidden="true">' +
              ticks +
              '<circle class="ts-gauge-track" cx="140" cy="140" r="' + radius + '"/>' +
              '<circle class="ts-gauge-arc" cx="140" cy="140" r="' + radius + '" stroke-dasharray="' + circumference.toFixed(2) + ' ' + circumference.toFixed(2) + '" transform="rotate(-90 140 140)"/>' +
              '<circle class="ts-gauge-tip" cx="140" cy="' + (140 - radius) + '" r="4.2"/>' +
            '</svg>' +
            '<div class="ts-gauge-center">' +
              '<div class="ts-gauge-time"></div>' +
              '<div class="ts-gauge-sub"></div>' +
            '</div>' +
          '</div>';
        const time = el.querySelector('.ts-gauge-time');
        return {
          arc: el.querySelector('.ts-gauge-arc'),
          tip: el.querySelector('.ts-gauge-tip'),
          time,
          timeNodes: createSplitTimeNodes(time),
          sub: el.querySelector('.ts-gauge-sub'),
          radius,
          circumference,
          lastText: ''
        };
      },
      update(st, d) {
        if (d.text !== st.lastText) {
          updateSplitTimeNodes(st.time, st.timeNodes, d);
          st.lastText = d.text;
        }
        const isFlow = d.mode === 'flow';
        const dashOffset = isFlow
          ? (st.circumference * (1 - d.progress))
          : (-st.circumference * d.progress);
        st.arc.style.strokeDashoffset = dashOffset.toFixed(2);
        const showArc = isFlow ? (d.progress > 0.0005) : (d.remaining > 0.001);
        st.arc.style.opacity = showArc ? '1' : '0';

        const angle = -Math.PI / 2 + d.progress * Math.PI * 2;
        const tx = (140 + Math.cos(angle) * st.radius).toFixed(2);
        const ty = (140 + Math.sin(angle) * st.radius).toFixed(2);
        st.tip.setAttribute('cx', tx);
        st.tip.setAttribute('cy', ty);
        st.tip.style.opacity = (isFlow || d.remaining > 0.001) ? '1' : '0';

        st.sub.textContent = isFlow
          ? (d.modeLabel + ' · Stopwatch')
          : (d.modeLabel + ' · ' + Math.round(d.remaining * 100) + '%');
      }
    },

    dots: {
      label: 'Dot Matrix',
      preview() {
        return '<div class="sp-dots">' + dotMatrixPreviewSvg('25:00') + '</div>';
      },
      mount(el) {
        const root = document.createElement('div');
        root.className = 'ts-dots';
        const row = document.createElement('div');
        row.className = 'dm-row';
        const prog = document.createElement('div');
        prog.className = 'dm-progress';
        prog.setAttribute('aria-hidden', 'true');
        const pdots = [];
        for (let i = 0; i < 24; i++) {
          const p = document.createElement('span');
          p.className = 'dm-pdot';
          prog.appendChild(p);
          pdots.push(p);
        }
        root.append(row, prog);
        el.appendChild(root);
        return { row, pdots, chars: [], layoutKey: '', lastText: '' };
      },
      update(st, d) {
        // Rebuild the character cells only when the template changes (e.g. "MM:SS" → "MMM:SS")
        const layoutKey = d.text.replace(/[0-9]/g, '#');
        if (layoutKey !== st.layoutKey) {
          st.layoutKey = layoutKey;
          st.row.textContent = '';
          st.chars = [];
          for (let i = 0; i < d.text.length; i++) {
            const isColon = d.text[i] === ':';
            const cols = isColon ? 1 : 5;
            const charEl = document.createElement('div');
            charEl.className = 'dm-char' + (isColon ? ' dm-colon' : '');
            charEl.style.gridTemplateColumns = 'repeat(' + cols + ', 1fr)';
            const dots = [];
            for (let j = 0; j < 7 * cols; j++) {
              const dot = document.createElement('span');
              dot.className = 'dm-dot';
              charEl.appendChild(dot);
              dots.push(dot);
            }
            st.row.appendChild(charEl);
            st.chars.push({ ch: null, cols, dots });
          }
        }

        if (d.text !== st.lastText) {
          st.lastText = d.text;
          for (let i = 0; i < d.text.length; i++) {
            const ch = d.text[i];
            const cell = st.chars[i];
            if (!cell || cell.ch === ch) continue;
            cell.ch = ch;
            const glyph = DOT_FONT[ch] || DOT_FONT['0'];
            let k = 0;
            for (let r = 0; r < 7; r++) {
              for (let c = 0; c < cell.cols; c++) {
                cell.dots[k++].classList.toggle('on', glyph[r][c] === '1');
              }
            }
          }
        }

        const lit = Math.round(d.progress * st.pdots.length);
        for (let i = 0; i < st.pdots.length; i++) {
          st.pdots[i].classList.toggle('on', i < lit);
        }
      }
    },

    pie: {
      label: 'Ambient Halo',
      preview() {
        return '<div class="sp-gauge">' +
          '<svg viewBox="0 0 40 40">' +
            '<circle cx="20" cy="20" r="17" fill="none" stroke="rgba(255,255,255,0.08)" stroke-width="1"/>' +
            '<circle cx="20" cy="20" r="14.5" fill="none" stroke="rgba(255,255,255,0.12)" stroke-width="2.2"/>' +
            '<circle cx="20" cy="20" r="14.5" fill="none" stroke="var(--accent)" stroke-width="2.4" stroke-linecap="round" stroke-dasharray="91.1" stroke-dashoffset="24" transform="rotate(-90 20 20)"/>' +
            '<circle cx="20" cy="5.5" r="2.2" fill="#ffffff"/>' +
          '</svg>' +
          '<span>25:00</span>' +
        '</div>';
      },
      mount(el) {
        const radius = 112;
        const circumference = 2 * Math.PI * radius;
        el.innerHTML =
          '<div class="ts-pie">' +
            '<svg class="ts-pie-svg" viewBox="0 0 280 280" aria-hidden="true">' +
              '<circle class="ts-halo-outer" cx="140" cy="140" r="128"/>' +
              '<circle class="ts-halo-aura" cx="140" cy="140" r="' + radius + '" stroke-dasharray="' + circumference.toFixed(2) + ' ' + circumference.toFixed(2) + '" transform="rotate(-90 140 140)"/>' +
              '<circle class="ts-halo-track" cx="140" cy="140" r="' + radius + '"/>' +
              '<circle class="ts-halo-inner" cx="140" cy="140" r="95"/>' +
              '<circle class="ts-halo-arc" cx="140" cy="140" r="' + radius + '" stroke-dasharray="' + circumference.toFixed(2) + ' ' + circumference.toFixed(2) + '" transform="rotate(-90 140 140)"/>' +
              '<circle class="ts-halo-tip-glow" cx="140" cy="' + (140 - radius) + '" r="8"/>' +
              '<circle class="ts-halo-tip" cx="140" cy="' + (140 - radius) + '" r="4.2"/>' +
            '</svg>' +
            '<div class="ts-pie-center">' +
              '<div class="ts-pie-time"></div>' +
              '<div class="ts-pie-sub"></div>' +
            '</div>' +
          '</div>';
        const time = el.querySelector('.ts-pie-time');
        return {
          aura: el.querySelector('.ts-halo-aura'),
          arc: el.querySelector('.ts-halo-arc'),
          tipGlow: el.querySelector('.ts-halo-tip-glow'),
          tip: el.querySelector('.ts-halo-tip'),
          time,
          timeNodes: createSplitTimeNodes(time),
          sub: el.querySelector('.ts-pie-sub'),
          radius,
          circumference,
          lastText: ''
        };
      },
      update(st, d) {
        if (d.text !== st.lastText) {
          updateSplitTimeNodes(st.time, st.timeNodes, d);
          st.lastText = d.text;
        }
        const isFlow = d.mode === 'flow';
        const dashOffset = isFlow
          ? (st.circumference * (1 - d.progress))
          : (-st.circumference * d.progress);
        const offsetStr = dashOffset.toFixed(2);
        const showArc = isFlow ? (d.progress > 0.0005) : (d.remaining > 0.001);

        st.arc.style.strokeDashoffset = offsetStr;
        st.arc.style.opacity = showArc ? '1' : '0';
        st.aura.style.strokeDashoffset = offsetStr;
        st.aura.style.opacity = showArc ? '0.16' : '0';

        const angle = -Math.PI / 2 + d.progress * Math.PI * 2;
        const tx = (140 + Math.cos(angle) * st.radius).toFixed(2);
        const ty = (140 + Math.sin(angle) * st.radius).toFixed(2);
        st.tip.setAttribute('cx', tx);
        st.tip.setAttribute('cy', ty);
        st.tipGlow.setAttribute('cx', tx);
        st.tipGlow.setAttribute('cy', ty);
        const showTip = isFlow || d.remaining > 0.001;
        st.tip.style.opacity = showTip ? '1' : '0';
        st.tipGlow.style.opacity = showTip ? '0.45' : '0';

        st.sub.textContent = isFlow ? d.modeLabel : (d.modeLabel + ' · ' + Math.round(d.remaining * 100) + '%');
      }
    }
  };

  /* ------------------------------------------------------------------------
     6b. CLOCK & TIMER FONTS (font registry: TIMER_FONTS)
     Each entry registers one font option shown in Settings and applied via CSS
     variables. Local ./fonts/*.woff2 files load first with system fallbacks.
     To add a new font later: add one @font-face rule + one entry here.
     ------------------------------------------------------------------------ */
  const TIMER_FONTS = {
    storybook: {
      label: 'Storybook',
      family: '"Fraunces", "Iowan Old Style", Georgia, "Times New Roman", serif',
      weight: 480,
      style: 'normal',
      stretch: 'normal',
      letterSpacing: '-0.02em'
    },
    bold: {
      label: 'Default Bold',
      family: '"TimerFont-DefaultBold", "Inter", "Plus Jakarta Sans", "Segoe UI Variable Display", "Segoe UI", system-ui, sans-serif',
      weight: 700,
      style: 'normal',
      stretch: 'normal',
      letterSpacing: '-0.03em'
    },
    light: {
      label: 'Default Light',
      family: '"TimerFont-DefaultLight", "Inter", "Plus Jakarta Sans", "Segoe UI Variable Display", "Segoe UI Light", "Segoe UI", system-ui, sans-serif',
      weight: 300,
      style: 'normal',
      stretch: 'normal',
      letterSpacing: '-0.03em'
    },
    soft: {
      label: 'Soft',
      family: '"TimerFont-Soft", "Nunito", "Fredoka", "Trebuchet MS", "Comic Sans MS", "ui-rounded", system-ui, sans-serif',
      weight: 700,
      style: 'normal',
      stretch: 'normal',
      letterSpacing: '0em'
    },
    bubble: {
      label: 'Bubble',
      family: '"TimerFont-Bubble", "Rubik Bubbles", "Modak", "Cooper Black", "Comic Sans MS", cursive, sans-serif',
      weight: 400,
      style: 'normal',
      stretch: 'normal',
      letterSpacing: '0.01em'
    },
    minimalLight: {
      label: 'Minimal Light',
      family: '"TimerFont-MinimalLight", "DM Sans", "Bahnschrift Light", "Candara Light", "Segoe UI Light", sans-serif',
      weight: 300,
      style: 'normal',
      stretch: 'normal',
      letterSpacing: '0.02em'
    },
    minimal: {
      label: 'Minimal',
      family: '"TimerFont-Minimal", "DM Sans", "Bahnschrift", "Calibri", "Segoe UI", sans-serif',
      weight: 600,
      style: 'normal',
      stretch: 'normal',
      letterSpacing: '0.01em'
    },
    serif: {
      label: 'Serif',
      family: '"TimerFont-Serif", "Playfair Display", "Lora", "Georgia", "Times New Roman", serif',
      weight: 700,
      style: 'normal',
      stretch: 'normal',
      letterSpacing: '-0.01em'
    },
    serifCondensed: {
      label: 'Serif Condensed',
      family: '"TimerFont-SerifCondensed", "Cormorant Garamond", "Bodoni Moda", "Constantia", "Palatino Linotype", Georgia, serif',
      weight: 700,
      style: 'normal',
      stretch: 'condensed',
      letterSpacing: '-0.01em'
    },
    sporty: {
      label: 'Sporty',
      family: '"TimerFont-Sporty", "Barlow Condensed", "Bahnschrift Condensed", "Franklin Gothic Medium", "Arial Narrow", Impact, sans-serif',
      weight: 800,
      style: 'italic',
      stretch: 'condensed',
      letterSpacing: '0.02em'
    },
    heavyWide: {
      label: 'Heavy Wide',
      family: '"TimerFont-HeavyWide", "Syne", "Archivo Black", "Arial Black", "Impact", sans-serif',
      weight: 800,
      style: 'normal',
      stretch: 'expanded',
      letterSpacing: '-0.01em'
    },
    digital: {
      label: 'Digital',
      family: '"TimerFont-Digital", "DSEG7 Classic", "Orbitron", "Consolas", "Cascadia Mono", "Lucida Console", monospace',
      weight: 700,
      style: 'normal',
      stretch: 'normal',
      letterSpacing: '0.05em'
    },
    handwritten: {
      label: 'Handwritten',
      family: '"TimerFont-Handwritten", "Caveat", "Patrick Hand", "Segoe Print", "Segoe Script", "Comic Sans MS", cursive',
      weight: 700,
      style: 'normal',
      stretch: 'normal',
      letterSpacing: '0.01em'
    }
  };

  /** Apply a registered font instantly without interrupting or resetting the timer. */
  function setTimerFont(id, persist) {
    const key = TIMER_FONTS[id] ? id : DEFAULT_SETTINGS.timerFont;
    const def = TIMER_FONTS[key];
    const rootStyle = document.documentElement.style;
    rootStyle.setProperty('--timer-font-family', def.family);
    rootStyle.setProperty('--timer-font-weight', String(def.weight || 400));
    rootStyle.setProperty('--timer-font-style', def.style || 'normal');
    rootStyle.setProperty('--timer-font-stretch', def.stretch || 'normal');
    rootStyle.setProperty('--timer-letter-spacing', def.letterSpacing || 'normal');
    document.body.dataset.timerFont = key;
    if (persist !== false) {
      settings.timerFont = key;
      saveSettings();
    }
    updateFontPickerSelection(key);
  }

  /* ------------------------------------------------------------------------
     6c. GARDEN (multi-species tree growth, memory tags, backup & restore)
     ------------------------------------------------------------------------ */

  const DEFAULT_GARDEN = {
    selectedSpecies: 'oak',
    currentNote: '',
    strictMode: false,
    totalFocusMinutes: 0,
    currentTree: null,
    trees: [],
    justCompletedFull: false,
    lastCompletedSpecies: 'oak'
  };

  let garden = null;
  let selectedTreeId = null;

  function getStageLabel(stage) {
    return (GARDEN_CONFIG.stageLabels && GARDEN_CONFIG.stageLabels[stage]) || stage || 'Seed';
  }

  function sanitizeSpecies(species) {
    return (typeof species === 'string' && TREE_SPECIES[species])
      ? species
      : (GARDEN_CONFIG.defaultSpecies || 'oak');
  }

  function getSpeciesLabel(species) {
    const sp = sanitizeSpecies(species);
    return (TREE_SPECIES[sp] && TREE_SPECIES[sp].label) || 'Oak';
  }

  function getSpeciesStageSvg(species, stage) {
    const sp = sanitizeSpecies(species);
    const stages = TREE_SPECIES[sp] && TREE_SPECIES[sp].stages;
    return (stages && stages[stage]) || TREE_SPECIES.oak.stages.seed;
  }

  /** Validate and sanitize garden data loaded from localStorage or backup (backward compatible). */
  function sanitizeGarden(raw) {
    const src = (raw && typeof raw === 'object') ? raw : {};
    const perStage = Math.max(1, Number(GARDEN_CONFIG.minutesPerStage) || 180);
    const maxStageIdx = Math.max(0, GARDEN_CONFIG.stages.length - 1);
    const defaultTreeMins = perStage * maxStageIdx;
    const g = {
      selectedSpecies: sanitizeSpecies(src.selectedSpecies),
      currentNote: typeof src.currentNote === 'string' ? src.currentNote.slice(0, 80) : '',
      strictMode: Boolean(src.strictMode),
      totalFocusMinutes: Math.max(0, Math.round(Number(src.totalFocusMinutes) || 0)),
      currentTree: null,
      trees: [],
      justCompletedFull: !!src.justCompletedFull,
      lastCompletedSpecies: sanitizeSpecies(src.lastCompletedSpecies || src.selectedSpecies)
    };

    if (src.currentTree && typeof src.currentTree === 'object') {
      let idx = clampInt(src.currentTree.stageIndex, 0, Math.max(0, maxStageIdx - 1), -1);
      if (idx === -1 && typeof src.currentTree.stage === 'string') {
        idx = GARDEN_CONFIG.stages.indexOf(src.currentTree.stage);
      }
      if (idx >= 0 && idx < maxStageIdx) {
        const stageMins = clampInt(src.currentTree.stageMinutes, 0, Math.max(0, perStage - 1), 0);
        const fallbackAccum = (idx * perStage) + stageMins;
        g.currentTree = {
          species: sanitizeSpecies(src.currentTree.species || g.selectedSpecies),
          stageIndex: idx,
          stage: GARDEN_CONFIG.stages[idx],
          stageMinutes: stageMins,
          minutes: clampInt(src.currentTree.minutes, fallbackAccum, 999999, fallbackAccum),
          plantedDate: normalizeDateKey(src.currentTree.plantedDate) || todayKey()
        };
        g.justCompletedFull = false;
      }
    }

    if (Array.isArray(src.trees)) {
      src.trees.forEach((item) => {
        if (!item || typeof item !== 'object') return;
        const dateStr = normalizeDateKey(item.date || item.completedDate) || todayKey();
        const isWithered = Boolean(item.withered);
        g.trees.push({
          id: typeof item.id === 'string' && item.id ? item.id : ('tree:' + Date.now().toString(36) + ':' + Math.random().toString(36).slice(2, 6)),
          species: sanitizeSpecies(item.species),
          withered: isWithered,
          date: dateStr,
          completedDate: dateStr,
          minutes: clampInt(item.minutes, isWithered ? 0 : 1, 999999, isWithered ? 0 : defaultTreeMins),
          note: typeof item.note === 'string' ? item.note.trim().slice(0, 80) : '',
          completedAt: Number.isFinite(Number(item.completedAt)) ? Number(item.completedAt) : Date.now()
        });
      });
    }

    return g;
  }

  function loadGarden() {
    let saved = {};
    try {
      saved = JSON.parse(localStorage.getItem(GARDEN_STORAGE_KEY)) || {};
    } catch (e) {
      saved = {};
    }
    return sanitizeGarden(saved);
  }

  function saveGarden() {
    try {
      localStorage.setItem(GARDEN_STORAGE_KEY, JSON.stringify(garden));
    } catch (e) {
      console.warn('Could not save garden:', e);
    }
  }

  /** Build the 4-species visual seed picker cards inside the Garden panel. */
  function buildSpeciesPicker() {
    if (!els.gardenSpeciesPicker) return;
    els.gardenSpeciesPicker.textContent = '';

    const keys = Object.keys(TREE_SPECIES);
    const frag = document.createDocumentFragment();

    keys.forEach((id) => {
      const def = TREE_SPECIES[id];
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'species-card';
      card.dataset.species = id;
      card.setAttribute('role', 'radio');
      card.setAttribute('aria-checked', 'false');

      const preview = document.createElement('div');
      preview.className = 'species-preview';
      preview.innerHTML = def.stages.full;

      const name = document.createElement('span');
      name.className = 'species-name';
      name.textContent = def.label;

      card.append(preview, name);
      card.addEventListener('click', () => setGardenSpecies(id));
      card.addEventListener('keydown', (e) => {
        if (e.key !== 'ArrowRight' && e.key !== 'ArrowDown' && e.key !== 'ArrowLeft' && e.key !== 'ArrowUp') return;
        e.preventDefault();
        const delta = (e.key === 'ArrowRight' || e.key === 'ArrowDown') ? 1 : -1;
        const nextIdx = (keys.indexOf(id) + delta + keys.length) % keys.length;
        const nextId = keys[nextIdx];
        setGardenSpecies(nextId);
        const nextBtn = els.gardenSpeciesPicker.querySelector('[data-species="' + nextId + '"]');
        if (nextBtn) nextBtn.focus();
      });
      frag.appendChild(card);
    });

    els.gardenSpeciesPicker.appendChild(frag);
  }

  function updateSpeciesPickerUI() {
    if (!els.gardenSpeciesPicker || !garden) return;
    const selected = sanitizeSpecies(garden.selectedSpecies);

    Array.from(els.gardenSpeciesPicker.querySelectorAll('.species-card')).forEach((card) => {
      const active = card.dataset.species === selected;
      card.classList.toggle('selected', active);
      card.setAttribute('aria-checked', String(active));
    });

    if (els.gardenSpeciesHint) {
      const isMidGrowth = garden.currentTree && (garden.currentTree.stageIndex > 0 || garden.currentTree.stageMinutes > 0);
      if (isMidGrowth && garden.currentTree.species !== selected) {
        els.gardenSpeciesHint.textContent = 'Next seed: ' + getSpeciesLabel(selected);
      } else {
        els.gardenSpeciesHint.textContent = getSpeciesLabel(selected);
      }
    }
  }

  function setGardenSpecies(speciesId) {
    if (!garden) return;
    const sp = sanitizeSpecies(speciesId);
    garden.selectedSpecies = sp;

    // If current seed hasn't gained any focus minutes yet, switch it straight away
    if (garden.currentTree && garden.currentTree.stageIndex === 0 && garden.currentTree.stageMinutes === 0) {
      garden.currentTree.species = sp;
    }

    saveGarden();
    renderGarden(false);
  }

  /**
   * Award earned Focus minutes to the garden tree.
   * Plants a seed using selectedSpecies when idle, advances stages every
   * GARDEN_CONFIG.minutesPerStage, and stores full trees with species/date/minutes/note.
   */
  function addGardenFocusMinutes(minutes) {
    let mins = Math.floor(Number(minutes) || 0);
    if (mins <= 0 || !garden) return;

    const perStage = Math.max(1, Number(GARDEN_CONFIG.minutesPerStage) || 180);
    const lastIdx = GARDEN_CONFIG.stages.length - 1;
    let stageAdvanced = false;
    let treesGrownNow = 0;

    garden.totalFocusMinutes += mins;

    while (mins > 0) {
      if (!garden.currentTree) {
        const sp = sanitizeSpecies(garden.selectedSpecies);
        garden.currentTree = {
          species: sp,
          stageIndex: 0,
          stage: GARDEN_CONFIG.stages[0],
          stageMinutes: 0,
          minutes: 0,
          plantedDate: todayKey()
        };
        garden.justCompletedFull = false;
        stageAdvanced = true;
      }

      const needed = Math.max(1, perStage - garden.currentTree.stageMinutes);
      const consumed = Math.min(mins, needed);
      mins -= consumed;
      garden.currentTree.stageMinutes += consumed;
      garden.currentTree.minutes = (Number(garden.currentTree.minutes) || 0) + consumed;

      if (consumed >= needed) {
        garden.currentTree.stageIndex += 1;
        garden.currentTree.stage = GARDEN_CONFIG.stages[Math.min(lastIdx, garden.currentTree.stageIndex)];
        garden.currentTree.stageMinutes = 0;
        stageAdvanced = true;

        if (garden.currentTree.stageIndex >= lastIdx) {
          const doneDate = todayKey();
          const grownTree = {
            id: 'tree:' + Date.now().toString(36) + ':' + Math.random().toString(36).slice(2, 6),
            species: sanitizeSpecies(garden.currentTree.species),
            withered: false,
            date: doneDate,
            completedDate: doneDate,
            minutes: Math.max(1, Number(garden.currentTree.minutes) || (perStage * lastIdx)),
            note: ((garden.currentNote && garden.currentNote.trim()) || (settings && settings.focusTask) || '').trim().slice(0, 80),
            completedAt: Date.now()
          };
          garden.trees.push(grownTree);
          garden.lastCompletedSpecies = grownTree.species;
          garden.currentNote = '';
          garden.currentTree = null;
          garden.justCompletedFull = (mins === 0);
          treesGrownNow += 1;
        }
      }
    }

    saveGarden();
    renderGarden(stageAdvanced);
    if (treesGrownNow > 0) {
      toast(treesGrownNow === 1
        ? 'A tree reached full growth in your garden!'
        : treesGrownNow + ' new full trees added to your garden!');
    }
  }

  function witherCurrentTree(elapsedMinutes) {
    if (!garden) return;
    const mins = Math.max(2, Math.floor(Number(elapsedMinutes) || 0));
    const sp = sanitizeSpecies(garden.currentTree ? garden.currentTree.species : garden.selectedSpecies);
    const doneDate = todayKey();
    const witheredTree = {
      id: 'tree:' + Date.now().toString(36) + ':' + Math.random().toString(36).slice(2, 6),
      species: sp,
      withered: true,
      date: doneDate,
      completedDate: doneDate,
      minutes: mins,
      note: ((garden.currentNote && garden.currentNote.trim()) || (settings && settings.focusTask) || 'Withered (early reset)').trim().slice(0, 80),
      completedAt: Date.now()
    };
    garden.trees.push(witheredTree);
    garden.currentTree = null;
    garden.currentNote = '';
    garden.justCompletedFull = false;
    saveGarden();
    renderGarden(false);
    toast('Strict Mode: Tree withered after early reset');
  }

  function formatFocusDuration(totalMin) {
    const m = Math.max(0, Math.round(totalMin || 0));
    if (m < 60) return m + 'm';
    const h = Math.floor(m / 60);
    const rem = m % 60;
    return rem > 0 ? h + 'h ' + rem + 'm' : h + 'h';
  }

  /** Render the 7-day local-date bar chart of focused minutes inside Garden stats. */
  function renderWeekChart() {
    if (!els.gardenWeekChart || !settings) return;
    const today = todayKey();
    const days = [];
    let weekSum = 0;

    for (let i = 6; i >= 0; i--) {
      const key = shiftDateKey(today, -i);
      const mins = (settings.dailyFocusMinutes && Number(settings.dailyFocusMinutes[key])) || 0;
      weekSum += mins;
      let dayLabel = 'Today';
      if (i > 0) {
        const parts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key);
        const dt = parts ? new Date(Number(parts[1]), Number(parts[2]) - 1, Number(parts[3]), 12, 0, 0, 0) : new Date();
        dayLabel = dt.toLocaleDateString([], { weekday: 'short' });
      }
      const qualified = Boolean(
        (settings.qualifiedDays && settings.qualifiedDays[key]) ||
        (settings.minStreakMinutes > 0 && mins >= settings.minStreakMinutes)
      );
      days.push({ key, mins, dayLabel, qualified, isToday: i === 0 });
    }

    const maxMins = Math.max(settings.minStreakMinutes || 25, ...days.map((d) => d.mins));
    els.gardenWeekChart.textContent = '';

    days.forEach((d) => {
      const col = document.createElement('div');
      col.className = 'chart-col';
      if (d.mins > 0) col.classList.add('has-mins');
      if (d.qualified) col.classList.add('qualified');
      if (d.isToday) col.classList.add('today');
      col.title = d.key + ': ' + d.mins + ' min';

      const val = document.createElement('span');
      val.className = 'chart-val';
      val.textContent = d.mins > 0 ? d.mins + 'm' : '0';

      const wrap = document.createElement('div');
      wrap.className = 'chart-bar-wrap';
      const fill = document.createElement('div');
      fill.className = 'chart-bar-fill';
      const heightPct = d.mins > 0 ? Math.max(8, Math.round((d.mins / maxMins) * 100)) : 0;
      fill.style.height = heightPct + '%';
      wrap.appendChild(fill);

      const day = document.createElement('span');
      day.className = 'chart-day';
      day.textContent = d.dayLabel;

      col.append(val, wrap, day);
      els.gardenWeekChart.appendChild(col);
    });

    if (els.gardenWeekTotal) {
      els.gardenWeekTotal.textContent = formatFocusDuration(weekSum) + ' total';
    }
  }

  function renderSelectedTreeDetail() {
    if (!els.gardenTreeDetail || !garden) return;
    const tree = selectedTreeId ? garden.trees.find((t) => t.id === selectedTreeId) : null;
    if (!tree) {
      selectedTreeId = null;
      els.gardenTreeDetail.hidden = true;
      return;
    }

    els.gardenTreeDetail.hidden = false;
    els.gardenDetailIcon.innerHTML = tree.withered ? WITHERED_TREE_SVG : getSpeciesStageSvg(tree.species, 'full');
    els.gardenDetailSpecies.textContent = (tree.withered ? 'Withered ' : '') + getSpeciesLabel(tree.species);
    els.gardenDetailSub.textContent = tree.date + ' · ' + formatFocusDuration(tree.minutes) + ' (' + tree.minutes + ' min)';
    if (document.activeElement !== els.gardenDetailNoteInput) {
      els.gardenDetailNoteInput.value = tree.note || '';
    }
  }

  /** Render the Garden panel stats, seed picker, growing showcase, and grown garden bed. */
  function renderGarden(triggerPop) {
    if (!garden || !els.gardenPanel) return;

    const perStage = Math.max(1, Number(GARDEN_CONFIG.minutesPerStage) || 180);
    const stages = GARDEN_CONFIG.stages;
    const totalTrees = garden.trees.length;
    const grownTrees = garden.trees.filter((t) => !t.withered).length;

    els.gardenTotalTrees.textContent = String(grownTrees);
    els.gardenTotalMinutes.textContent = formatFocusDuration(garden.totalFocusMinutes);

    let visualSpecies = sanitizeSpecies(garden.selectedSpecies);
    let visualStage = stages[0];
    let activeStepIdx = -1;
    let stageMins = 0;
    let pct = 0;
    let titleText = getSpeciesLabel(visualSpecies) + ' · Ready to plant';
    let statText = 'Ready';
    let progressLabel = '0 / ' + perStage + ' min until next growth';

    if (garden.currentTree) {
      visualSpecies = sanitizeSpecies(garden.currentTree.species);
      visualStage = garden.currentTree.stage;
      activeStepIdx = garden.currentTree.stageIndex;
      stageMins = garden.currentTree.stageMinutes;
      pct = Math.min(100, Math.round((stageMins / perStage) * 100));
      titleText = getSpeciesLabel(visualSpecies) + ' · ' + getStageLabel(visualStage);
      statText = getStageLabel(visualStage) + ' (' + pct + '%)';
      progressLabel = stageMins + ' / ' + perStage + ' min until next growth';
    } else if (garden.justCompletedFull) {
      visualSpecies = sanitizeSpecies(garden.lastCompletedSpecies || garden.selectedSpecies);
      visualStage = stages[stages.length - 1];
      activeStepIdx = stages.length - 1;
      pct = 100;
      titleText = getSpeciesLabel(visualSpecies) + ' · Full Tree grown!';
      statText = getStageLabel(visualStage);
      progressLabel = perStage + ' / ' + perStage + ' min until next growth';
    }

    els.gardenCurrentStage.textContent = statText;
    els.gardenStageTitle.textContent = titleText;
    els.gardenProgressBar.style.width = pct + '%';
    els.gardenProgressText.textContent = progressLabel;

    if (els.gardenTreeNote && document.activeElement !== els.gardenTreeNote) {
      els.gardenTreeNote.value = garden.currentNote || '';
    }
    if (els.gardenStrictMode) {
      els.gardenStrictMode.checked = Boolean(garden.strictMode);
    }

    renderWeekChart();
    updateSpeciesPickerUI();

    // Stage showcase SVG + pop animation on stage advance
    els.gardenStageVisual.classList.remove('tree-pop');
    if (triggerPop) void els.gardenStageVisual.offsetWidth;
    els.gardenStageVisual.innerHTML = getSpeciesStageSvg(visualSpecies, visualStage);
    if (triggerPop) els.gardenStageVisual.classList.add('tree-pop');

    // 5-stage progress pills
    els.gardenStageSteps.textContent = '';
    stages.forEach((st, idx) => {
      const dot = document.createElement('span');
      dot.className = 'garden-step-dot';
      dot.title = getStageLabel(st);
      if (activeStepIdx >= 0) {
        if (idx < activeStepIdx) dot.classList.add('done');
        else if (idx === activeStepIdx) dot.classList.add('active');
      }
      els.gardenStageSteps.appendChild(dot);
    });

    // Scenic garden bed with permanently grown trees + interactive tooltip & click details
    els.gardenBedCount.textContent = totalTrees > 0
      ? '(' + grownTrees + (totalTrees > grownTrees ? ' grown · ' + totalTrees + ' total' : '') + ')'
      : '';
    els.gardenBedTrees.textContent = '';
    els.gardenBedEmpty.hidden = totalTrees > 0;

    garden.trees.forEach((tree) => {
      const spLabel = (tree.withered ? 'Withered ' : '') + getSpeciesLabel(tree.species);
      const item = document.createElement('button');
      item.type = 'button';
      item.className = 'garden-tree-item' + (tree.withered ? ' withered' : '');
      if (selectedTreeId === tree.id) item.classList.add('selected');
      item.setAttribute(
        'aria-label',
        spLabel + ', ' + tree.date + ', ' + tree.minutes + ' minutes' + (tree.note ? ', ' + tree.note : '')
      );

      const art = document.createElement('div');
      art.innerHTML = tree.withered ? WITHERED_TREE_SVG : getSpeciesStageSvg(tree.species, 'full');

      if (tree.note) {
        const noteDot = document.createElement('span');
        noteDot.className = 'garden-tree-has-note';
        noteDot.setAttribute('aria-hidden', 'true');
        item.appendChild(noteDot);
      }

      const dateTag = document.createElement('span');
      dateTag.className = 'garden-tree-date';
      dateTag.textContent = tree.date;

      const tooltip = document.createElement('div');
      tooltip.className = 'garden-tree-tooltip';
      const ttTitle = document.createElement('span');
      ttTitle.className = 'tt-title';
      ttTitle.textContent = spLabel;
      const ttMeta = document.createElement('span');
      ttMeta.className = 'tt-meta';
      ttMeta.textContent = tree.date + ' · ' + tree.minutes + ' min';
      tooltip.append(ttTitle, ttMeta);

      if (tree.note) {
        const ttNote = document.createElement('span');
        ttNote.className = 'tt-note';
        ttNote.textContent = tree.note;
        tooltip.appendChild(ttNote);
      }

      item.append(art, dateTag, tooltip);
      item.addEventListener('click', () => {
        selectedTreeId = (selectedTreeId === tree.id) ? null : tree.id;
        renderGarden(false);
        if (selectedTreeId && els.gardenTreeDetail) {
          els.gardenTreeDetail.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
      });

      els.gardenBedTrees.appendChild(item);
    });

    renderSelectedTreeDetail();
  }

  /** Export 100% of settings, streak stats, tasks, scratchpad, preferences, and garden data to .json. */
  function exportBackup() {
    if (els.focusTaskInput && settings) {
      settings.focusTask = els.focusTaskInput.value.slice(0, 80);
    }
    if (els.scratchpadInput && settings) {
      settings.scratchpad = els.scratchpadInput.value.slice(0, 10000);
    }
    if (els.userNameInput && settings) {
      settings.userName = els.userNameInput.value.trim().slice(0, 32);
    }
    if (els.gardenTreeNote && garden) {
      garden.currentNote = els.gardenTreeNote.value.slice(0, 80);
    }
    saveSettings();
    saveGarden();

    const today = todayKey();
    const rawStorage = {};
    rawStorage[STORAGE_KEY] = settings;
    rawStorage[GARDEN_STORAGE_KEY] = garden;
    rawStorage[HISTORY_STORAGE_KEY] = historyLog;
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (!k || k.indexOf('focusTimer.') !== 0) continue;
        const v = localStorage.getItem(k);
        try { rawStorage[k] = JSON.parse(v); } catch (_) { rawStorage[k] = v; }
      }
    } catch (_) {}

    const payload = {
      app: 'focus-timer',
      version: 2,
      exportedAt: new Date().toISOString(),
      exportedLocalDate: today,
      settings,
      garden,
      history: historyLog,
      localStorage: rawStorage
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'focus-timer-backup-' + today + '.json';
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast('Backup exported');
  }

  /** Restore settings, streak stats, preferences, and garden data from an uploaded .json backup file. */
  async function importBackup(file) {
    if (!file) return;
    try {
      const text = typeof file.text === 'function'
        ? await file.text()
        : await new Promise((resolve, reject) => {
            const r = new FileReader();
            r.onload = () => resolve(String(r.result || ''));
            r.onerror = () => reject(r.error);
            r.readAsText(file);
          });
      const parsed = JSON.parse(text);
      const rawMap = parsed && parsed.localStorage && typeof parsed.localStorage === 'object' ? parsed.localStorage : null;
      const incomingSettings = (parsed && parsed.settings && typeof parsed.settings === 'object')
        ? parsed.settings
        : (rawMap && rawMap[STORAGE_KEY] && typeof rawMap[STORAGE_KEY] === 'object' ? rawMap[STORAGE_KEY] : null);
      const incomingGarden = (parsed && parsed.garden && typeof parsed.garden === 'object')
        ? parsed.garden
        : (rawMap && rawMap[GARDEN_STORAGE_KEY] && typeof rawMap[GARDEN_STORAGE_KEY] === 'object' ? rawMap[GARDEN_STORAGE_KEY] : null);
      const incomingHistory = (parsed && Array.isArray(parsed.history))
        ? parsed.history
        : (rawMap && Array.isArray(rawMap[HISTORY_STORAGE_KEY]) ? rawMap[HISTORY_STORAGE_KEY] : null);

      if (!parsed || typeof parsed !== 'object' || (!incomingSettings && !incomingGarden && !incomingHistory)) {
        throw new Error('Unrecognized backup format');
      }

      if (rawMap) {
        Object.keys(rawMap).forEach((k) => {
          if (k.indexOf('focusTimer.') === 0 && k !== STORAGE_KEY && k !== GARDEN_STORAGE_KEY && k !== HISTORY_STORAGE_KEY) {
            try {
              const val = typeof rawMap[k] === 'string' ? rawMap[k] : JSON.stringify(rawMap[k]);
              localStorage.setItem(k, val);
            } catch (_) {}
          }
        });
      }

      if (incomingSettings) {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(incomingSettings));
        settings = loadSettings();
        saveSettings();
      }
      if (incomingGarden) {
        garden = sanitizeGarden(incomingGarden);
        selectedTreeId = null;
        saveGarden();
      }
      if (incomingHistory) {
        historyLog = sanitizeHistory(incomingHistory);
        editingHistoryId = null;
        saveHistory();
      }

      populateForm();
      setMoodTheme(settings.moodTheme, false);
      setTimerStyle(settings.timerStyle, false);
      setTimerFont(settings.timerFont, false);
      setWeatherEffect(settings.weatherEffect, false);
      ambientAudio.sync(false);
      syncZenMode();

      if (settings.backgroundId) {
        const bgItem = bg.items.find((i) => i.id === settings.backgroundId);
        if (bgItem) selectBackground(bgItem.id);
      }

      if (isIdle()) {
        setMode(settings.mode, false);
      } else {
        render();
      }
      renderGarden(true);
      renderPurposeChips();
      renderHistory();
      toast('Backup restored');
    } catch (err) {
      console.warn('Backup import failed:', err);
      toast('Could not import backup: invalid file');
    }
  }

  /* ------------------------------------------------------------------------
     6d. SESSION ACTIVITY LOG & QUICK PURPOSE CHIPS (localStorage)
     ------------------------------------------------------------------------ */

  const MAX_HISTORY_ENTRIES = 5000;
  let historyLog = [];
  let editingHistoryId = null;

  function isUntitledPurpose(purpose) {
    const t = typeof purpose === 'string' ? purpose.trim() : '';
    return !t || /^untitled (flow|focus)$/i.test(t);
  }

  function sanitizeHistory(raw) {
    if (!Array.isArray(raw)) return [];
    const list = [];
    raw.forEach((item, idx) => {
      if (!item || typeof item !== 'object') return;
      const mode = item.mode === 'flow' ? 'flow' : 'focus';
      const fallback = mode === 'flow' ? 'Untitled Flow' : 'Untitled Focus';
      const rawPurpose = typeof item.purpose === 'string' ? item.purpose.trim().slice(0, 80) : '';
      const purpose = rawPurpose || fallback;
      const minutes = clampInt(item.minutes, 1, 99999, 1);
      const date = normalizeDateKey(item.date) || todayKey();
      const completedAt = (typeof item.completedAt === 'string' && /^\d{2}:\d{2}$/.test(item.completedAt))
        ? item.completedAt
        : '00:00';
      const id = (typeof item.id === 'string' && item.id)
        ? item.id
        : ('hist:' + date + ':' + idx + ':' + Math.random().toString(36).slice(2, 6));
      list.push({ id, purpose, mode, minutes, date, completedAt });
    });
    return list.slice(0, MAX_HISTORY_ENTRIES);
  }

  function loadHistory() {
    try {
      const parsed = JSON.parse(localStorage.getItem(HISTORY_STORAGE_KEY));
      return sanitizeHistory(parsed);
    } catch (_) {
      return [];
    }
  }

  function saveHistory() {
    try {
      localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(historyLog));
    } catch (e) {
      console.warn('Could not save history:', e);
    }
  }

  function recordSession(mode, minutes) {
    const mins = Math.floor(Number(minutes) || 0);
    if (mins < 1) return;

    const sessionMode = mode === 'flow' ? 'flow' : 'focus';
    const rawPurpose = ((els.focusTaskInput && els.focusTaskInput.value) || (settings && settings.focusTask) || '').trim().slice(0, 80);
    const fallback = sessionMode === 'flow' ? 'Untitled Flow' : 'Untitled Focus';
    const purpose = rawPurpose || fallback;

    if (settings && !isUntitledPurpose(purpose)) {
      const lower = purpose.toLowerCase();
      if (Array.isArray(settings.hiddenPurposes) && settings.hiddenPurposes.indexOf(lower) !== -1) {
        settings.hiddenPurposes = settings.hiddenPurposes.filter((x) => x !== lower);
        saveSettings();
      }
    }

    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    const entry = {
      id: 'hist:' + Date.now().toString(36) + ':' + Math.random().toString(36).slice(2, 6),
      purpose,
      mode: sessionMode,
      minutes: mins,
      date: todayKey(now),
      completedAt: hh + ':' + mm
    };

    historyLog.unshift(entry);
    if (historyLog.length > MAX_HISTORY_ENTRIES) historyLog.length = MAX_HISTORY_ENTRIES;
    saveHistory();
    renderPurposeChips();
    renderHistory();
  }

  function updatePurposeChipSelection() {
    if (!els.purposeChips || !settings) return;
    const activeKey = (settings.focusTask || '').trim().toLowerCase();
    Array.from(els.purposeChips.querySelectorAll('.purpose-chip')).forEach((chip) => {
      const match = Boolean(activeKey && chip.dataset.purposeKey === activeKey);
      chip.classList.toggle('active', match);
    });
  }

  function renderPurposeChips() {
    if (!els.purposeChips || !settings) return;
    const hidden = new Set(Array.isArray(settings.hiddenPurposes) ? settings.hiddenPurposes : []);
    const seen = new Set();
    const suggestions = [];

    for (let i = 0; i < historyLog.length && suggestions.length < 6; i++) {
      const p = (historyLog[i].purpose || '').trim();
      if (!p || isUntitledPurpose(p)) continue;
      const key = p.toLowerCase();
      if (hidden.has(key) || seen.has(key)) continue;
      seen.add(key);
      suggestions.push({ label: p, key });
    }

    els.purposeChips.textContent = '';
    if (!suggestions.length) {
      els.purposeChips.hidden = true;
      return;
    }

    const activeKey = (settings.focusTask || '').trim().toLowerCase();
    const frag = document.createDocumentFragment();

    suggestions.forEach((item) => {
      const chip = document.createElement('div');
      chip.className = 'purpose-chip';
      chip.dataset.purposeKey = item.key;
      chip.setAttribute('role', 'listitem');
      if (activeKey && activeKey === item.key) chip.classList.add('active');

      const selBtn = document.createElement('button');
      selBtn.type = 'button';
      selBtn.className = 'purpose-chip-select';
      selBtn.title = 'Use subject: ' + item.label;
      selBtn.textContent = item.label;
      selBtn.addEventListener('click', () => {
        settings.focusTask = item.label.slice(0, 80);
        if (els.focusTaskInput) els.focusTaskInput.value = settings.focusTask;
        saveSettings();
        syncFocusTaskUI();
      });

      const remBtn = document.createElement('button');
      remBtn.type = 'button';
      remBtn.className = 'purpose-chip-remove';
      remBtn.title = 'Remove "' + item.label + '" from suggestions';
      remBtn.setAttribute('aria-label', 'Remove ' + item.label + ' from suggestions');
      remBtn.textContent = '\u00D7';
      remBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (!Array.isArray(settings.hiddenPurposes)) settings.hiddenPurposes = [];
        if (settings.hiddenPurposes.indexOf(item.key) === -1) {
          settings.hiddenPurposes.push(item.key);
          if (settings.hiddenPurposes.length > 100) settings.hiddenPurposes.shift();
          saveSettings();
        }
        renderPurposeChips();
      });

      chip.append(selBtn, remBtn);
      frag.appendChild(chip);
    });

    els.purposeChips.appendChild(frag);
    els.purposeChips.hidden = false;
  }

  function formatHistoryDayLabel(dateKeyStr, today, yesterday) {
    if (dateKeyStr === today) return 'Today';
    if (dateKeyStr === yesterday) return 'Yesterday';
    const parts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKeyStr);
    if (!parts) return dateKeyStr;
    const dt = new Date(Number(parts[1]), Number(parts[2]) - 1, Number(parts[3]), 12, 0, 0, 0);
    return dt.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
  }

  function renderHistory() {
    if (!els.historyPanel || !settings) return;
    const filter = settings.historyFilter || 'today';
    const today = todayKey();
    const yesterday = shiftDateKey(today, -1);
    const weekStart = shiftDateKey(today, -6);

    if (els.historyFilters) {
      Array.from(els.historyFilters.querySelectorAll('.history-filter-btn')).forEach((btn) => {
        const active = btn.dataset.filter === filter;
        btn.classList.toggle('active', active);
        btn.setAttribute('aria-selected', String(active));
      });
    }

    const filtered = historyLog.filter((entry) => {
      if (filter === 'today') return entry.date === today;
      if (filter === '7days') return entry.date >= weekStart && entry.date <= today;
      return true;
    });

    const totalMins = filtered.reduce((acc, item) => acc + (Number(item.minutes) || 0), 0);
    if (els.historyTotalSummary) {
      els.historyTotalSummary.textContent = filtered.length
        ? (filtered.length + (filtered.length === 1 ? ' session · ' : ' sessions · ') + formatFocusDuration(totalMins))
        : '0m';
    }

    // Subject breakdown (grouped case-insensitively, sorted by total minutes descending)
    const subjectMap = {};
    filtered.forEach((entry) => {
      const label = (entry.purpose || '').trim() || (entry.mode === 'flow' ? 'Untitled Flow' : 'Untitled Focus');
      const key = label.toLowerCase();
      if (!subjectMap[key]) {
        subjectMap[key] = { label, minutes: 0, sessions: 0 };
      }
      subjectMap[key].minutes += Number(entry.minutes) || 0;
      subjectMap[key].sessions += 1;
    });
    const subjectGroups = Object.keys(subjectMap)
      .map((k) => subjectMap[k])
      .sort((a, b) => b.minutes - a.minutes);

    if (els.historySubjectPills) {
      els.historySubjectPills.textContent = '';
      if (subjectGroups.length) {
        const pillFrag = document.createDocumentFragment();
        subjectGroups.forEach((grp) => {
          const pill = document.createElement('span');
          pill.className = 'history-subject-pill';
          pill.title = grp.label + ' · ' + formatFocusDuration(grp.minutes) + ' (' + grp.sessions + (grp.sessions === 1 ? ' session)' : ' sessions)');

          const nameSpan = document.createElement('span');
          nameSpan.className = 'history-subject-name';
          nameSpan.textContent = grp.label;

          const sepSpan = document.createElement('span');
          sepSpan.textContent = '·';

          const minsSpan = document.createElement('span');
          minsSpan.className = 'history-subject-mins';
          minsSpan.textContent = grp.minutes + 'm';

          pill.append(nameSpan, sepSpan, minsSpan);
          pillFrag.appendChild(pill);
        });
        els.historySubjectPills.appendChild(pillFrag);
      }
    }
    if (els.historySubjectsEmpty) els.historySubjectsEmpty.hidden = subjectGroups.length > 0;

    // Chronological activity list (newest first, grouped by local calendar day)
    if (els.historyList) {
      els.historyList.textContent = '';
      if (filtered.length) {
        const listFrag = document.createDocumentFragment();
        let lastDate = null;

        filtered.forEach((entry) => {
          if (entry.date !== lastDate) {
            lastDate = entry.date;
            const dayHeader = document.createElement('div');
            dayHeader.className = 'history-day-header';
            dayHeader.textContent = formatHistoryDayLabel(entry.date, today, yesterday);
            listFrag.appendChild(dayHeader);
          }

          const row = document.createElement('div');
          row.className = 'history-item';

          const main = document.createElement('div');
          main.className = 'history-item-main';

          if (editingHistoryId === entry.id) {
            const editInput = document.createElement('input');
            editInput.type = 'text';
            editInput.className = 'history-edit-input';
            editInput.maxLength = 80;
            editInput.value = isUntitledPurpose(entry.purpose) ? '' : entry.purpose;
            editInput.placeholder = 'Enter subject / purpose…';
            editInput.setAttribute('aria-label', 'Edit session purpose');

            let committed = false;
            const commitEdit = () => {
              if (committed) return;
              committed = true;
              const nextVal = editInput.value.trim().slice(0, 80);
              const fallback = entry.mode === 'flow' ? 'Untitled Flow' : 'Untitled Focus';
              entry.purpose = nextVal || fallback;
              editingHistoryId = null;
              saveHistory();
              renderPurposeChips();
              renderHistory();
            };

            editInput.addEventListener('keydown', (e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                commitEdit();
              } else if (e.key === 'Escape') {
                e.preventDefault();
                e.stopPropagation();
                committed = true;
                editingHistoryId = null;
                renderHistory();
              }
            });
            editInput.addEventListener('blur', commitEdit);

            main.appendChild(editInput);
            setTimeout(() => {
              editInput.focus({ preventScroll: true });
              editInput.select();
            }, 0);
          } else {
            const titleBtn = document.createElement('button');
            titleBtn.type = 'button';
            titleBtn.className = 'history-item-purpose' + (isUntitledPurpose(entry.purpose) ? ' untitled' : '');
            titleBtn.title = 'Click to edit subject';
            titleBtn.textContent = entry.purpose;
            titleBtn.addEventListener('click', () => {
              editingHistoryId = entry.id;
              renderHistory();
            });
            main.appendChild(titleBtn);
          }

          const meta = document.createElement('div');
          meta.className = 'history-item-meta';

          const modeBadge = document.createElement('span');
          modeBadge.className = 'history-mode-badge mode-' + entry.mode;
          modeBadge.textContent = entry.mode === 'flow' ? 'Flow' : 'Focus';

          const timeSpan = document.createElement('span');
          timeSpan.textContent = entry.date + ' · ' + entry.completedAt;

          meta.append(modeBadge, timeSpan);
          main.appendChild(meta);

          const right = document.createElement('div');
          right.className = 'history-item-right';

          const minsLabel = document.createElement('span');
          minsLabel.className = 'history-item-mins';
          minsLabel.textContent = entry.minutes + 'm';

          const delBtn = document.createElement('button');
          delBtn.type = 'button';
          delBtn.className = 'history-item-delete';
          delBtn.title = 'Delete entry';
          delBtn.setAttribute('aria-label', 'Delete session ' + entry.purpose);
          delBtn.textContent = '\u00D7';
          delBtn.addEventListener('click', () => {
            historyLog = historyLog.filter((item) => item.id !== entry.id);
            if (editingHistoryId === entry.id) editingHistoryId = null;
            saveHistory();
            renderPurposeChips();
            renderHistory();
            toast('Session deleted');
          });

          right.append(minsLabel, delBtn);
          row.append(main, right);
          listFrag.appendChild(row);
        });

        els.historyList.appendChild(listFrag);
      }
    }
    if (els.historyListEmpty) els.historyListEmpty.hidden = filtered.length > 0;
  }

  /* ------------------------------------------------------------------------
     7. TIMER ENGINE
     The remaining time is measured against a target timestamp (endTime)
     instead of counting ticks, so it stays accurate when the browser
     throttles timers in background tabs.
     ------------------------------------------------------------------------ */

  const timer = {
    mode: 'focus',
    totalMs: 0,        // full length of the current session
    remainingMs: 0,    // time left (updated while running)
    elapsedMs: 0,      // count-up elapsed time for Flow stopwatch
    startTime: 0,      // Date.now() anchor for Flow stopwatch
    endTime: 0,        // Date.now() value when the session should end
    running: false,
    tickId: null,      // interval that refreshes the display
    endId: null        // one-shot timeout for the exact end moment
  };

  function durationMs(mode) {
    return mode === 'flow' ? 0 : settings.durations[mode] * 60 * 1000;
  }

  function isIdle() {
    if (timer.mode === 'flow') return !timer.running && timer.elapsedMs === 0;
    return !timer.running && timer.remainingMs === timer.totalMs;
  }

  /**
   * Handle stopping an in-progress Focus session early (on Reset or Mode Switch).
   * When Garden Strict Mode is ON and 2+ minutes elapsed, withers the tree instead
   * of awarding partial minutes.
   */
  function harvestEarlyFocusMinutes() {
    if (timer.mode !== 'focus') return;
    if (timer.running) {
      timer.remainingMs = Math.max(0, timer.endTime - Date.now());
    }
    if (timer.remainingMs <= 0 || timer.remainingMs >= timer.totalMs) return;

    const elapsedSeconds = Math.max(0, Math.floor((timer.totalMs - timer.remainingMs) / 1000));
    const wholeMinutes = Math.floor(elapsedSeconds / 60);
    // Prevent double-harvesting if both switchMode and reset fire
    timer.remainingMs = timer.totalMs;

    if (garden && garden.strictMode) {
      if (wholeMinutes >= 2) {
        witherCurrentTree(wholeMinutes);
      }
      return;
    }

    if (wholeMinutes > 0) {
      addGardenFocusMinutes(wholeMinutes);
      toast('+' + wholeMinutes + 'm added to your garden');
    }
  }

  function stopTicking() {
    clearInterval(timer.tickId);
    clearTimeout(timer.endId);
    timer.tickId = null;
    timer.endId = null;
  }

  /**
   * Switch to a mode and reset the timer to that mode's full duration (or 00:00 in Flow).
   * @param {string} mode       'focus' | 'short' | 'long' | 'flow'
   * @param {boolean} autoStart start timing straight away
   */
  function setMode(mode, autoStart) {
    if (!MODES[mode]) return;
    harvestEarlyFocusMinutes();
    stopTicking();
    timer.mode = mode;
    timer.running = false;
    timer.elapsedMs = 0;
    timer.startTime = 0;
    timer.totalMs = durationMs(mode);
    timer.remainingMs = timer.totalMs;

    settings.mode = mode;
    saveSettings();
    document.body.dataset.mode = mode;

    cycleQuote(Boolean(activeStyle.id));
    syncZenMode();
    render();
    if (autoStart) start();
  }

  function start() {
    if (timer.running) return;
    const wasIdle = isIdle();
    sound.unlock(); // we're inside a click, a good moment to enable audio
    timer.running = true;

    if (timer.mode === 'flow') {
      timer.startTime = Date.now() - timer.elapsedMs;
      timer.tickId = setInterval(tick, 250);
    } else {
      if (timer.remainingMs <= 0) timer.remainingMs = timer.totalMs;
      timer.endTime = Date.now() + timer.remainingMs;
      // Refresh the display 4×/sec. A separate one-shot timeout handles the
      // exact end, because a single timeout is throttled far less than a
      // repeating interval when the tab is in the background.
      timer.tickId = setInterval(tick, 250);
      timer.endId = setTimeout(tick, timer.remainingMs + 20);
    }
    if (wasIdle && settings.completedFocus > 0) {
      cycleQuote(true);
    }
    syncZenMode();
    render();
  }

  function pause() {
    if (!timer.running) return;
    if (timer.mode === 'flow') {
      timer.elapsedMs = Math.max(0, Date.now() - timer.startTime);
    } else {
      timer.remainingMs = Math.max(0, timer.endTime - Date.now());
    }
    stopTicking();
    timer.running = false;
    syncZenMode();
    render();
  }

  function toggleStartPause() {
    if (timer.running) pause(); else start();
  }

  function reset() {
    harvestEarlyFocusMinutes();
    stopTicking();
    timer.running = false;
    if (timer.mode === 'flow') {
      timer.elapsedMs = 0;
      timer.startTime = 0;
    } else {
      timer.totalMs = durationMs(timer.mode);
      timer.remainingMs = timer.totalMs;
    }
    syncZenMode();
    render();
  }

  /** Complete an open-ended Flow session and award all elapsed whole minutes. */
  function finishFlow() {
    if (timer.mode !== 'flow') return;
    if (timer.running) {
      timer.elapsedMs = Math.max(0, Date.now() - timer.startTime);
    }
    stopTicking();
    timer.running = false;
    syncZenMode();

    const wholeMinutes = Math.floor(timer.elapsedMs / 60000);
    timer.elapsedMs = 0;
    timer.startTime = 0;

    if (wholeMinutes < 1) {
      render();
      toast('Focus for at least 1 minute to claim Flow time');
      return;
    }

    sound.chime();
    const today = todayKey();
    if (settings.statsDate !== today) {
      settings.completedFocus = 0;
    }
    settings.completedFocus += 1;
    settings.statsDate = today;

    if (!settings.dailyFocusMinutes || typeof settings.dailyFocusMinutes !== 'object') {
      settings.dailyFocusMinutes = {};
    }
    if (!settings.qualifiedDays || typeof settings.qualifiedDays !== 'object') {
      settings.qualifiedDays = {};
    }
    settings.dailyFocusMinutes[today] = (Number(settings.dailyFocusMinutes[today]) || 0) + wholeMinutes;
    if (wholeMinutes >= settings.minStreakMinutes) {
      settings.qualifiedDays[today] = true;
    }
    recalculateStreak(settings, today);
    saveSettings();
    addGardenFocusMinutes(wholeMinutes);
    recordSession('flow', wholeMinutes);
    cycleQuote(true);
    render();
    celebrate();
    toast('Flow finished! +' + wholeMinutes + 'm added');
  }

  /** Runs on every interval tick, and also when the tab becomes visible again. */
  function tick() {
    if (!timer.running) return;
    if (timer.mode === 'flow') {
      timer.elapsedMs = Math.max(0, Date.now() - timer.startTime);
      render();
      return;
    }
    timer.remainingMs = Math.max(0, timer.endTime - Date.now());
    if (timer.remainingMs <= 0) {
      complete();
    } else {
      render();
    }
  }

  /** The session finished: play the chime, count it, and move on to the next mode. */
  function complete() {
    stopTicking();
    timer.running = false;
    timer.remainingMs = 0;

    sound.chime();

    let next;
    let auto;
    if (timer.mode === 'focus') {
      const today = todayKey();
      if (settings.statsDate !== today) {
        settings.completedFocus = 0;
      }
      settings.completedFocus += 1;
      settings.statsDate = today;

      // Track daily focus minutes and streak strictly in local YYYY-MM-DD
      const sessionMinutes = Math.max(1, Math.round(timer.totalMs / 60000));
      if (!settings.dailyFocusMinutes || typeof settings.dailyFocusMinutes !== 'object') {
        settings.dailyFocusMinutes = {};
      }
      if (!settings.qualifiedDays || typeof settings.qualifiedDays !== 'object') {
        settings.qualifiedDays = {};
      }
      settings.dailyFocusMinutes[today] = (Number(settings.dailyFocusMinutes[today]) || 0) + sessionMinutes;
      if (sessionMinutes >= settings.minStreakMinutes) {
        settings.qualifiedDays[today] = true;
      }
      recalculateStreak(settings, today);
      addGardenFocusMinutes(sessionMinutes);
      recordSession('focus', sessionMinutes);

      next = settings.completedFocus % settings.longBreakInterval === 0 ? 'long' : 'short';
      auto = settings.autoStartBreaks;
      celebrate();
      notify('Focus session complete', next === 'long' ? 'Time for a long break.' : 'Time for a short break.');
      toast('Nice work! ' + (next === 'long' ? 'Time for a long break.' : 'Time for a short break.'));
    } else {
      next = 'focus';
      auto = settings.autoStartFocus;
      notify('Break is over', 'Ready to focus again?');
      toast('Break is over. Ready to focus?');
    }
    saveSettings();
    setMode(next, auto);
  }

  /** Change mode from the UI; asks first if a session is running. */
  function switchModeFromUI(mode) {
    if (mode === timer.mode && isIdle()) return;
    if (timer.running && !confirm('A timer is running. Switch mode and reset it?')) return;
    setMode(mode, false);
  }

  /* ------------------------------------------------------------------------
     7b. GREETING, LIVE CLOCK, OFFLINE QUOTES, BREATHING GUIDE & ZEN AUTO-HIDE
     ------------------------------------------------------------------------ */

  let currentQuoteIndex = -1;
  let quoteFadeTimer = null;
  let breathingInterval = null;
  let breathingStartMs = 0;
  let zenIdleTimer = null;

  function updateGreetingClock() {
    if (!els.liveClock) return;
    const now = new Date();
    const clockStr = now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    if (els.liveClock.textContent !== clockStr) {
      els.liveClock.textContent = clockStr;
    }
    if (els.liveDate) {
      const dateStr = now.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
      if (els.liveDate.textContent !== dateStr) els.liveDate.textContent = dateStr;
    }
    const h = now.getHours();
    const base = h < 5 ? 'Good night' : (h < 12 ? 'Good morning' : (h < 18 ? 'Good afternoon' : 'Good evening'));
    const name = settings && settings.userName ? settings.userName.trim() : '';
    const greetingStr = name ? (base + ', ' + name) : base;
    // Big hero greeting (tall screens) and the compact pill version (short screens)
    [els.greetingText, els.greetingPill].forEach((el) => {
      if (el && el.textContent !== greetingStr) el.textContent = greetingStr;
    });
  }

  /** Short celebratory burst around the timer when a focus session is completed. */
  function celebrate() {
    if (document.hidden || !els.timerStage) return;
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const rect = els.timerStage.getBoundingClientRect();
    const wrap = document.createElement('div');
    wrap.className = 'celebrate';
    wrap.setAttribute('aria-hidden', 'true');
    wrap.style.left = (rect.left + rect.width / 2) + 'px';
    wrap.style.top = (rect.top + rect.height / 2) + 'px';
    const ring = document.createElement('span');
    ring.className = 'celebrate-ring';
    wrap.appendChild(ring);
    // Leaves and petals: theme accent, spring greens, a petal pink and warm cream
    const colors = ['var(--accent)', '#9cc96a', '#f6b9c4', '#fff6dc', '#c8dc7c', 'var(--theme-accent-long)'];
    const reach = Math.max(140, Math.min(window.innerWidth, window.innerHeight) * 0.3);
    for (let i = 0; i < 28; i++) {
      const p = document.createElement('span');
      p.className = 'celebrate-p';
      const ang = (i / 28) * Math.PI * 2 + Math.random() * 0.4;
      const dist = reach * (0.45 + Math.random() * 0.6);
      p.style.setProperty('--dx', (Math.cos(ang) * dist).toFixed(1) + 'px');
      p.style.setProperty('--dy', (Math.sin(ang) * dist * 0.8).toFixed(1) + 'px');
      p.style.setProperty('--s', (9 + Math.random() * 9).toFixed(1) + 'px');
      p.style.setProperty('--r', Math.round((Math.random() < 0.5 ? -1 : 1) * (80 + Math.random() * 160)) + 'deg');
      p.style.setProperty('--c', colors[i % colors.length]);
      p.style.animationDelay = Math.round(Math.random() * 140) + 'ms';
      wrap.appendChild(p);
    }
    document.body.appendChild(wrap);
    setTimeout(() => wrap.remove(), 2000);
  }

  let lastCycleDotsKey = '';

  /** Dots under the timer: progress through the current long-break cycle. */
  function renderCycleDots(completed) {
    if (!els.cycleDots) return;
    const interval = Math.max(2, settings.longBreakInterval || 4);
    let filled = completed % interval;
    if (filled === 0 && completed > 0 && timer.mode === 'long') filled = interval;
    const current = timer.mode === 'focus' ? filled : -1;
    const key = interval + ':' + filled + ':' + current;
    if (key === lastCycleDotsKey) return;
    lastCycleDotsKey = key;
    els.cycleDots.textContent = '';
    for (let i = 0; i < interval; i++) {
      const dot = document.createElement('i');
      if (i < filled) dot.className = 'done';
      else if (i === current) dot.className = 'current';
      els.cycleDots.appendChild(dot);
    }
    els.cycleDots.title = filled + ' of ' + interval + ' focus sessions until a long break';
  }

  function syncQuoteUI() {
    if (!els.quoteBar) return;
    const enabled = Boolean(settings && settings.quotesEnabled);
    els.quoteBar.hidden = !enabled;
    if (enabled && currentQuoteIndex === -1) {
      cycleQuote(false);
    }
  }

  function cycleQuote(animate) {
    if (!els.quoteBar || !els.quoteText || !FOCUS_QUOTES.length) return;
    let idx = Math.floor(Math.random() * FOCUS_QUOTES.length);
    if (FOCUS_QUOTES.length > 1 && idx === currentQuoteIndex) {
      idx = (idx + 1 + Math.floor(Math.random() * (FOCUS_QUOTES.length - 1))) % FOCUS_QUOTES.length;
    }
    currentQuoteIndex = idx;
    const nextQuote = '\u201C' + FOCUS_QUOTES[idx] + '\u201D';

    clearTimeout(quoteFadeTimer);
    if (animate && !els.quoteBar.hidden) {
      els.quoteBar.classList.add('quote-fade');
      quoteFadeTimer = setTimeout(() => {
        els.quoteText.textContent = nextQuote;
        els.quoteBar.classList.remove('quote-fade');
      }, 170);
    } else {
      els.quoteBar.classList.remove('quote-fade');
      els.quoteText.textContent = nextQuote;
    }
  }

  function updateBreathingFrame() {
    if (!els.breathingGuide || !els.breathingRing || !els.breathingPhase || els.breathingGuide.hidden) return;
    const cycleMs = 14000;
    const pos = (Date.now() - breathingStartMs) % cycleMs;
    let scale;
    let label;
    if (pos < 4000) {
      const t = pos / 4000;
      scale = 0.64 + 0.36 * t;
      label = 'Inhale \u00B7 ' + Math.max(1, Math.ceil((4000 - pos) / 1000)) + 's';
    } else if (pos < 8000) {
      scale = 1.0;
      label = 'Hold \u00B7 ' + Math.max(1, Math.ceil((8000 - pos) / 1000)) + 's';
    } else {
      const t = (pos - 8000) / 6000;
      scale = 1.0 - 0.36 * t;
      label = 'Exhale \u00B7 ' + Math.max(1, Math.ceil((14000 - pos) / 1000)) + 's';
    }
    els.breathingRing.style.setProperty('--breath-scale', scale.toFixed(3));
    if (els.breathingPhase.textContent !== label) {
      els.breathingPhase.textContent = label;
    }
  }

  function syncBreathingGuide() {
    if (!els.breathingGuide) return;
    const isBreak = timer.mode === 'short' || timer.mode === 'long';
    const shouldShow = Boolean(settings && settings.breathingGuide && isBreak);
    if (!shouldShow) {
      els.breathingGuide.hidden = true;
      clearInterval(breathingInterval);
      breathingInterval = null;
      return;
    }
    if (els.breathingGuide.hidden) {
      breathingStartMs = Date.now();
      els.breathingGuide.hidden = false;
    }
    updateBreathingFrame();
    if (!breathingInterval) {
      breathingInterval = setInterval(updateBreathingFrame, 80);
    }
  }

  function hasBlockingOverlayOpen() {
    if (document.querySelector('.panel.open')) return true;
    if (els.scratchpadPanel && !els.scratchpadPanel.hidden) return true;
    if (els.ambientPanel && !els.ambientPanel.hidden) return true;
    if (isEditableTarget(document.activeElement)) return true;
    return false;
  }

  function clearZenHide() {
    clearTimeout(zenIdleTimer);
    zenIdleTimer = null;
    document.body.classList.remove('zen-hidden');
  }

  function syncZenMode() {
    clearTimeout(zenIdleTimer);
    zenIdleTimer = null;
    if (!settings || !settings.zenMode || !timer.running || hasBlockingOverlayOpen()) {
      document.body.classList.remove('zen-hidden');
      return;
    }
    zenIdleTimer = setTimeout(() => {
      if (settings && settings.zenMode && timer.running && !hasBlockingOverlayOpen()) {
        document.body.classList.add('zen-hidden');
      }
    }, 5000);
  }

  function bindZenActivity() {
    const onActivity = () => {
      document.body.classList.remove('zen-hidden');
      syncZenMode();
    };
    ['mousemove', 'mousedown', 'keydown', 'touchstart', 'wheel'].forEach((evt) => {
      document.addEventListener(evt, onActivity, { passive: true });
    });
    document.addEventListener('focusout', () => {
      setTimeout(syncZenMode, 20);
    });
  }

  /* ------------------------------------------------------------------------
     8. RENDERING
     ------------------------------------------------------------------------ */

  const activeStyle = {
    id: null,
    def: null,
    state: null
  };

  /** Highlight the active card in the Settings Timer Style picker. */
  function updateStylePickerSelection(id) {
    if (!els.stylePicker) return;
    els.stylePicker.querySelectorAll('.style-card').forEach((card) => {
      const selected = card.dataset.style === id;
      card.classList.toggle('selected', selected);
      card.setAttribute('aria-checked', String(selected));
    });
  }

  /**
   * Switch to another renderer from TIMER_STYLES without resetting the timer.
   * @param {string}  id       Key in TIMER_STYLES
   * @param {boolean} persist  Save the choice to localStorage
   */
  function setTimerStyle(id, persist) {
    if (!TIMER_STYLES[id]) id = DEFAULT_SETTINGS.timerStyle;
    if (persist) {
      settings.timerStyle = id;
      saveSettings();
    }
    if (activeStyle.id === id) {
      updateStylePickerSelection(id);
      return;
    }

    if (activeStyle.def && typeof activeStyle.def.unmount === 'function') {
      activeStyle.def.unmount(activeStyle.state, els.timerStage);
    }
    els.timerStage.textContent = '';

    const def = TIMER_STYLES[id];
    activeStyle.id = id;
    activeStyle.def = def;
    activeStyle.state = def.mount(els.timerStage);

    const showBar = Boolean(def.showProgressBar);
    els.progressWrap.hidden = !showBar;
    document.body.dataset.timerStyle = id;
    document.body.dataset.hasSubbar = showBar ? 'true' : 'false';

    updateStylePickerSelection(id);
    render();
  }

  let lastIndicatorMode = null;

  /** Slide the mode switcher glass pill cleanly behind the active mode tab. */
  function updateModeIndicator(noAnim) {
    if (!els.modeIndicator || !els.modesNav) return;
    const activeBtn = els.modeButtons.find((b) => b.dataset.mode === timer.mode);
    if (!activeBtn) return;
    const left = activeBtn.offsetLeft;
    const width = activeBtn.offsetWidth;
    if (width <= 0) return;

    if (noAnim) els.modeIndicator.classList.add('no-anim');
    els.modeIndicator.style.width = width + 'px';
    els.modeIndicator.style.transform = 'translateX(' + left + 'px)';
    els.modeIndicator.classList.add('ready');
    if (noAnim) {
      void els.modeIndicator.offsetWidth;
      els.modeIndicator.classList.remove('no-anim');
    }
    lastIndicatorMode = timer.mode;
  }

  function render() {
    const isFlow = timer.mode === 'flow';
    if (timer.running) {
      if (isFlow) {
        timer.elapsedMs = Math.max(0, Date.now() - timer.startTime);
      } else {
        timer.remainingMs = Math.max(0, timer.endTime - Date.now());
      }
    }
    const parts = isFlow ? formatFlowParts(timer.elapsedMs) : formatParts(timer.remainingMs);
    const progress = isFlow
      ? ((timer.elapsedMs % 3600000) / 3600000)
      : (timer.totalMs ? Math.min(1, Math.max(0, 1 - timer.remainingMs / timer.totalMs)) : 0);
    const remaining = 1 - progress;

    if (activeStyle.def) {
      activeStyle.def.update(activeStyle.state, {
        text: parts.text,
        minutes: parts.minutes,
        seconds: parts.seconds,
        progress: progress,
        remaining: remaining,
        remainingMs: isFlow ? timer.elapsedMs : timer.remainingMs,
        totalMs: timer.totalMs,
        mode: timer.mode,
        modeLabel: MODES[timer.mode].label,
        running: timer.running,
        idle: isIdle()
      });
    }

    els.timerStage.setAttribute('aria-label', parts.text + (isFlow ? ' elapsed, ' : ' remaining, ') + MODES[timer.mode].label);

    const title = timer.running ? (parts.text + ' \u2022 ' + MODES[timer.mode].label) : 'Focus';
    if (document.title !== title) document.title = title;

    if (!els.progressWrap.hidden) {
      els.progressBar.style.width = (progress * 100).toFixed(2) + '%';
    }

    // Start / Pause / Resume label & Finish Flow button
    const startWhat = timer.mode === 'focus' ? 'Start focus' : (timer.mode === 'flow' ? 'Start flow' : 'Start break');
    const startText = timer.running ? 'Pause' : (isIdle() ? startWhat : 'Resume');
    if (els.startLabel) {
      if (els.startLabel.textContent !== startText) els.startLabel.textContent = startText;
    } else {
      els.startBtn.textContent = startText;
    }
    els.startBtn.classList.toggle('is-running', timer.running);
    if (els.finishFlowBtn) {
      els.finishFlowBtn.hidden = !isFlow;
      els.finishFlowBtn.disabled = isFlow && !timer.running && timer.elapsedMs === 0;
    }
    document.body.classList.toggle('is-running', timer.running);
    document.body.classList.toggle('is-paused', !timer.running && !isIdle());

    // Active mode tab + animated sliding pill
    els.modeButtons.forEach((btn) => {
      const active = btn.dataset.mode === timer.mode;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', String(active));
    });
    if (lastIndicatorMode !== timer.mode) {
      updateModeIndicator(lastIndicatorMode === null);
    }

    // Handle local midnight rollover gracefully while tab remains open
    const today = todayKey();
    if (settings.statsDate !== today) {
      settings.statsDate = today;
      settings.completedFocus = 0;
      recalculateStreak(settings, today);
      saveSettings();
      renderWeekChart();
      renderHistory();
    }

    // Status line
    const n = settings.completedFocus;
    const statusStr = timer.mode === 'focus'
      ? '#' + (n + 1) + ' · ' + MODES.focus.status
      : MODES[timer.mode].status + (n > 0 ? ' · ' + n + ' done today' : '');
    const statusTarget = els.statusText || els.status;
    if (statusTarget.textContent !== statusStr) statusTarget.textContent = statusStr;
    renderCycleDots(n);

    // Estimated cycle finish time (hidden in open-ended Flow mode)
    if (els.finishEstimate) {
      if (isFlow) {
        els.finishEstimate.hidden = true;
      } else {
        const interval = Math.max(2, settings.longBreakInterval || 4);
        const remSessions = interval - (n % interval);
        const msLeft = timer.mode === 'focus'
          ? timer.remainingMs + (remSessions - 1) * (durationMs('short') + durationMs('focus'))
          : timer.remainingMs + remSessions * durationMs('focus') + (remSessions - 1) * durationMs('short');
        const finishDate = new Date(Date.now() + Math.max(0, msLeft));
        const finishStr = finishDate.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
        const estimateStr = remSessions + (remSessions === 1 ? ' session finishes at ' : ' sessions finish at ') + finishStr;
        els.finishEstimate.hidden = false;
        if (els.finishEstimate.textContent !== estimateStr) els.finishEstimate.textContent = estimateStr;
      }
    }

    // Corner daily streak & focus stats badge
    if (els.streakBadge) {
      const cur = settings.currentStreak || 0;
      const best = settings.longestStreak || 0;
      const todayMin = (settings.dailyFocusMinutes && Number(settings.dailyFocusMinutes[today])) || 0;
      els.streakBadge.classList.toggle('has-streak', cur > 0);

      const countStr = cur + 'd';
      if (els.streakCount.textContent !== countStr) els.streakCount.textContent = countStr;

      const detailStr = todayMin + 'm today · Best ' + best + 'd';
      if (els.streakDetail.textContent !== detailStr) els.streakDetail.textContent = detailStr;

      const tip = 'Current streak: ' + cur + (cur === 1 ? ' day' : ' days') +
        ' · Longest: ' + best + (best === 1 ? ' day' : ' days') +
        ' · Today: ' + todayMin + ' min (min ' + settings.minStreakMinutes + ' min/session)' +
        ' · Click for Study Log';
      if (els.streakBadge.title !== tip) els.streakBadge.title = tip;
    }

    syncBreathingGuide();
    updateGreetingClock();
  }

  /* ------------------------------------------------------------------------
     9. INDEXEDDB: stores your uploaded images as Blobs so they survive a
     refresh. Each record is { id, name, blob, addedAt }.
     ------------------------------------------------------------------------ */

  const idb = {
    db: null,

    open() {
      return new Promise((resolve, reject) => {
        if (!window.indexedDB) {
          reject(new Error('IndexedDB not supported'));
          return;
        }
        let req;
        try {
          req = indexedDB.open(DB_NAME, 1);
        } catch (e) {
          reject(e); // some browsers throw synchronously on file:// or in private mode
          return;
        }
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(DB_STORE)) {
            db.createObjectStore(DB_STORE, { keyPath: 'id' });
          }
        };
        req.onsuccess = () => { this.db = req.result; resolve(); };
        req.onerror = () => reject(req.error);
      });
    },

    /** Wrap a single store request in a Promise. */
    request(mode, makeRequest) {
      return new Promise((resolve, reject) => {
        const tx = this.db.transaction(DB_STORE, mode);
        const req = makeRequest(tx.objectStore(DB_STORE));
        let result;
        req.onsuccess = () => { result = req.result; };
        tx.oncomplete = () => resolve(result);
        tx.onerror = () => reject(tx.error || req.error);
        tx.onabort = () => reject(tx.error || new Error('Transaction aborted'));
      });
    },

    getAll()     { return this.request('readonly',  (s) => s.getAll()).then((r) => r || []); },
    put(record)  { return this.request('readwrite', (s) => s.put(record)); },
    remove(id)   { return this.request('readwrite', (s) => s.delete(id)); },
    clear()      { return this.request('readwrite', (s) => s.clear()); }
  };

  /* ------------------------------------------------------------------------
     10. BACKGROUND MANAGER
     All backgrounds go into one list of items:
       { id, name, source: 'user'|'default'|'gradient', kind: 'image'|'gradient',
         url?, css?, deletable }
     ------------------------------------------------------------------------ */

  const bg = {
    items: [],
    currentId: null,   // selected item
    shownId: null,     // item actually shown on screen (after it loaded)
    layers: [],        // the two crossfade layers
    active: 0,         // index of the layer currently visible
    token: 0,          // ignores slow image loads that were superseded
    dbReady: false
  };

  /** Items from backgrounds/backgrounds.js (window.DEFAULT_BACKGROUNDS). */
  function defaultItems() {
    const list = Array.isArray(window.DEFAULT_BACKGROUNDS) ? window.DEFAULT_BACKGROUNDS : [];
    return list.map((entry) => {
      const file = typeof entry === 'string' ? entry : (entry && entry.file);
      if (!file) return null;
      return {
        id: 'default:' + file,
        name: (entry && entry.name) || fileNameToLabel(file),
        source: 'default',
        kind: 'image',
        // Encode each path segment so spaces, #, etc. in file names work
        url: 'backgrounds/' + String(file).split('/').map(encodeURIComponent).join('/'),
        deletable: false
      };
    }).filter(Boolean);
  }

  /** Turn an IndexedDB record into a gallery item, with an object URL for the Blob. */
  function userRecordToItem(record) {
    return {
      id: record.id,
      name: fileNameToLabel(record.name),
      source: 'user',
      kind: 'image',
      url: URL.createObjectURL(record.blob),
      deletable: true
    };
  }

  /** Animated canvas scenes from scenes.js (empty if that file is missing). */
  let sceneEngine = null;
  function sceneItems() {
    const S = window.FocusScenes;
    if (!sceneEngine || !S || !Array.isArray(S.list)) return [];
    return S.list.map((s) => ({
      id: 'scene:' + s.id,
      sceneId: s.id,
      name: s.name,
      grade: s.grade === 'paper' ? 'paper' : 'ink',
      source: 'scene',
      kind: 'scene',
      deletable: false
    }));
  }

  /**
   * Interface grade: "paper" (cream surfaces, ink text) for bright day scenes,
   * "ink" (dark glass, cream text) for everything else — unless Settings forces one.
   */
  const UI_GRADES = {
    auto:  { label: 'Auto',  icon: '◐' },
    paper: { label: 'Paper', icon: '☀' },
    ink:   { label: 'Ink',   icon: '☾' }
  };
  let sceneGrade = 'ink';
  function applyGrade() {
    const choice = settings ? settings.uiGrade : 'auto';
    const grade = choice === 'paper' || choice === 'ink' ? choice : sceneGrade;
    if (document.body.dataset.grade !== grade) document.body.dataset.grade = grade;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', grade === 'paper' ? '#f6f1e3' : '#18211f');
  }

  function buildGradePicker() {
    if (!els.gradePicker) return;
    els.gradePicker.innerHTML = '';
    const keys = Object.keys(UI_GRADES);
    keys.forEach((id) => {
      const def = UI_GRADES[id];
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'weather-chip';
      chip.dataset.grade = id;
      chip.setAttribute('role', 'radio');
      chip.setAttribute('aria-checked', 'false');
      const icon = document.createElement('span');
      icon.className = 'weather-chip-icon';
      icon.setAttribute('aria-hidden', 'true');
      icon.textContent = def.icon;
      const label = document.createElement('span');
      label.className = 'weather-chip-label';
      label.textContent = def.label;
      chip.append(icon, label);
      chip.addEventListener('click', () => setUiGrade(id));
      chip.addEventListener('keydown', (e) => {
        if (e.key !== 'ArrowRight' && e.key !== 'ArrowDown' && e.key !== 'ArrowLeft' && e.key !== 'ArrowUp') return;
        e.preventDefault();
        const delta = (e.key === 'ArrowRight' || e.key === 'ArrowDown') ? 1 : -1;
        const nextId = keys[(keys.indexOf(id) + delta + keys.length) % keys.length];
        setUiGrade(nextId);
        const nextBtn = els.gradePicker.querySelector('[data-grade="' + nextId + '"]');
        if (nextBtn) nextBtn.focus();
      });
      els.gradePicker.appendChild(chip);
    });
  }

  function updateGradePickerSelection() {
    if (!els.gradePicker) return;
    Array.from(els.gradePicker.querySelectorAll('.weather-chip')).forEach((chip) => {
      const active = chip.dataset.grade === settings.uiGrade;
      chip.classList.toggle('selected', active);
      chip.setAttribute('aria-checked', String(active));
    });
  }

  function setUiGrade(id) {
    settings.uiGrade = UI_GRADES[id] ? id : 'auto';
    saveSettings();
    applyGrade();
    updateGradePickerSelection();
  }

  function gradientItems() {
    const themeGrads = Object.keys(MOOD_THEMES).map((id) => {
      const t = MOOD_THEMES[id];
      return { id: t.gradientId, name: t.label, css: t.css, source: 'gradient', kind: 'gradient', deletable: false };
    });
    const classicGrads = BUILTIN_GRADIENTS.map((g) => ({
      id: g.id, name: g.name, css: g.css, source: 'gradient', kind: 'gradient', deletable: false
    }));
    return themeGrads.concat(classicGrads);
  }

  /** Background to use when nothing (valid) is selected: folder images, then living scenes, your images, theme gradient. */
  function pickFallback(excludeId) {
    const order = ['default', 'scene', 'user', 'gradient'];
    for (const source of order) {
      if (source === 'gradient' && settings && MOOD_THEMES[settings.moodTheme]) {
        const themeGradId = MOOD_THEMES[settings.moodTheme].gradientId;
        const themeMatch = bg.items.find((i) => i.id === themeGradId && i.id !== excludeId);
        if (themeMatch) return themeMatch;
      }
      const found = bg.items.find((i) => i.source === source && i.id !== excludeId);
      if (found) return found;
    }
    return null;
  }

  /** Value for the CSS background-image property. */
  function cssBackground(item) {
    return item.kind === 'gradient' ? item.css : 'url("' + item.url.replace(/"/g, '%22') + '")';
  }

  /**
   * Crossfade to an item: preload the image, put it on the hidden layer,
   * then swap which layer is visible (the CSS transition does the fade).
   */
  function showBackground(item) {
    const token = ++bg.token;

    if (item.kind === 'scene') {
      // Living scene: fade the canvas in over the image layers, then hide them
      if (sceneEngine && sceneEngine.show(item.sceneId)) {
        bg.layers[bg.active].classList.remove('visible');
        bg.shownId = item.id;
        document.body.dataset.bgKind = 'scene';
        sceneGrade = item.grade === 'paper' ? 'paper' : 'ink';
        applyGrade();
      } else if (!bg.shownId) {
        showBackground(gradientItems()[0]);
      }
      return;
    }

    const swap = () => {
      if (token !== bg.token) return; // a newer selection won, so skip this one
      const next = bg.layers[1 - bg.active];
      const current = bg.layers[bg.active];
      next.style.backgroundImage = cssBackground(item);
      next.classList.add('visible');
      current.classList.remove('visible');
      bg.active = 1 - bg.active;
      bg.shownId = item.id;
      document.body.dataset.bgKind = item.kind;
      if (sceneEngine) sceneEngine.hide();
      // Photos and gradients can be any brightness: dark glass reads on all of them
      sceneGrade = 'ink';
      applyGrade();
    };

    if (item.kind === 'gradient') {
      swap();
      return;
    }

    const img = new Image();
    img.onload = () => {
      // decode() makes sure the image is ready to paint, so the fade doesn't stutter
      (img.decode ? img.decode().catch(() => {}) : Promise.resolve()).then(swap);
    };
    img.onerror = () => {
      if (token !== bg.token) return;
      toast('Could not load "' + item.name + '"');
      // If nothing is shown yet, use a gradient so the screen isn't empty
      if (!bg.shownId) showBackground(gradientItems()[0]);
    };
    img.src = item.url;
  }

  /** Select a background: save the choice, highlight its thumbnail, and crossfade to it. */
  function selectBackground(id) {
    const item = bg.items.find((i) => i.id === id);
    if (!item) return;
    bg.currentId = id;
    settings.backgroundId = id;
    saveSettings();
    document.querySelectorAll('.thumb').forEach((t) => {
      t.classList.toggle('selected', t.dataset.id === id);
    });
    if (bg.shownId !== id) showBackground(item);
    updateSpacesSelection();
  }

  /** Build one thumbnail element. */
  function createThumb(item) {
    const el = document.createElement('div');
    el.className = 'thumb' + (item.id === bg.currentId ? ' selected' : '');
    el.dataset.id = item.id;
    el.tabIndex = 0;
    el.setAttribute('role', 'button');
    el.setAttribute('aria-label', 'Use background ' + item.name);
    el.title = item.name;

    if (item.kind === 'gradient') {
      el.style.backgroundImage = item.css;
    } else if (item.kind === 'scene') {
      el.classList.add('scene');
      if (window.FocusScenes && window.FocusScenes.thumbnailAsync) {
        window.FocusScenes.thumbnailAsync(item.sceneId, (url) => {
          if (url) el.style.backgroundImage = 'url("' + url + '")';
        });
      }
      const live = document.createElement('span');
      live.className = 'thumb-live';
      live.textContent = 'Live';
      el.appendChild(live);
    } else {
      const img = document.createElement('img');
      img.alt = '';
      img.loading = 'lazy';
      img.decoding = 'async';
      img.onerror = () => el.classList.add('broken');
      img.src = item.url;
      el.appendChild(img);
    }

    const label = document.createElement('span');
    label.className = 'thumb-label';
    label.textContent = item.name;
    el.appendChild(label);

    if (item.deletable) {
      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'thumb-delete';
      del.title = 'Delete';
      del.setAttribute('aria-label', 'Delete ' + item.name);
      del.textContent = '×';
      del.addEventListener('click', (e) => {
        e.stopPropagation(); // don't also select the image
        deleteBackground(item.id);
      });
      el.appendChild(del);
    }

    el.addEventListener('click', () => selectBackground(item.id));
    el.addEventListener('keydown', (e) => {
      if (e.target !== el) return;
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        selectBackground(item.id);
      }
    });
    return el;
  }

  /** Re-render all three gallery sections. */
  function renderGallery() {
    const containers = {
      scene: els.galleryScenes,
      user: els.galleryUser,
      default: els.galleryDefault,
      gradient: els.galleryGradients
    };
    const frag = {};
    Object.keys(containers).forEach((k) => {
      if (containers[k]) containers[k].textContent = '';
      frag[k] = document.createDocumentFragment();
    });
    bg.items.forEach((item) => {
      if (frag[item.source]) frag[item.source].appendChild(createThumb(item));
    });
    Object.keys(containers).forEach((k) => {
      if (containers[k]) containers[k].appendChild(frag[k]);
    });

    els.userEmpty.hidden = bg.items.some((i) => i.source === 'user');
    els.defaultEmpty.hidden = bg.items.some((i) => i.source === 'default');
    if (els.scenesSection) els.scenesSection.hidden = !bg.items.some((i) => i.source === 'scene');
  }

  /* ---------- Spaces (scene + weather + mood + sound mix presets) ---------- */

  function buildSpaces() {
    if (!els.spacesGrid) return;
    els.spacesGrid.textContent = '';
    const S = window.FocusScenes;
    if (!sceneEngine || !S) {
      if (els.spacesSection) els.spacesSection.hidden = true;
      return;
    }
    SPACES.forEach((sp) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'space-card';
      card.dataset.space = sp.id;
      card.setAttribute('aria-pressed', 'false');

      const art = document.createElement('span');
      art.className = 'space-art';
      art.setAttribute('aria-hidden', 'true');
      if (S.thumbnailAsync) {
        S.thumbnailAsync(sp.scene, (url) => {
          if (url) art.style.backgroundImage = 'url("' + url + '")';
        });
      }

      const info = document.createElement('span');
      info.className = 'space-info';
      const name = document.createElement('span');
      name.className = 'space-name';
      name.textContent = sp.name;
      const desc = document.createElement('span');
      desc.className = 'space-desc';
      desc.textContent = sp.desc;
      const chips = document.createElement('span');
      chips.className = 'space-sounds';
      Object.keys(sp.sounds).forEach((ch) => {
        if (!AMBIENT_SOUNDS[ch]) return;
        const icon = document.createElement('span');
        icon.className = 'space-sound';
        icon.title = AMBIENT_SOUNDS[ch].label;
        icon.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + AMBIENT_SOUNDS[ch].icon + '</svg>';
        chips.appendChild(icon);
      });
      info.append(name, desc, chips);
      card.append(art, info);
      card.addEventListener('click', () => applySpace(sp.id));
      els.spacesGrid.appendChild(card);
    });
    updateSpacesSelection();
  }

  function updateSpacesSelection() {
    if (!els.spacesGrid || !settings) return;
    els.spacesGrid.querySelectorAll('.space-card').forEach((card) => {
      const sp = SPACES.find((s) => s.id === card.dataset.space);
      const on = Boolean(sp && settings.backgroundId === 'scene:' + sp.scene && settings.moodTheme === sp.theme);
      card.classList.toggle('selected', on);
      card.setAttribute('aria-pressed', String(on));
    });
  }

  function applySpace(id) {
    const sp = SPACES.find((s) => s.id === id);
    if (!sp || !bg.items.some((i) => i.id === 'scene:' + sp.scene)) return;
    sound.unlock(); // inside a click: a good moment to allow audio
    if (MOOD_THEMES[sp.theme]) {
      setMoodTheme(sp.theme, false);
      settings.moodTheme = sp.theme;
    }
    setWeatherEffect(sp.weather, true);
    AMBIENT_CHANNELS.forEach((ch) => {
      const entry = settings.ambient[ch];
      if (!entry) return;
      const vol = sp.sounds[ch];
      if (vol) {
        entry.volume = vol;
        entry.muted = false;
      } else {
        entry.muted = true;
      }
    });
    saveSettings();
    ambientAudio.sync(true);
    selectBackground('scene:' + sp.scene);
    toast(sp.name + ' · space applied');
  }

  /** Save the chosen files to IndexedDB and add them to the gallery. */
  async function addFiles(fileList) {
    if (!bg.dbReady) {
      toast('Custom images are unavailable (no IndexedDB)');
      return;
    }
    const files = Array.from(fileList || []).filter((f) => f.type && f.type.indexOf('image/') === 0);
    if (!files.length) {
      toast('No image files found');
      return;
    }

    const added = [];
    for (const file of files) {
      const record = {
        id: 'user:' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8),
        name: file.name,
        blob: file,           // a File is a Blob, so IndexedDB can store it directly
        addedAt: Date.now()
      };
      try {
        await idb.put(record);
        added.push(userRecordToItem(record));
      } catch (e) {
        console.error('Failed to store image', e);
        toast(e && e.name === 'QuotaExceededError' ? 'Storage is full, so the image was not saved' : 'Could not save "' + file.name + '"');
        break;
      }
    }
    if (!added.length) return;

    // Keep user images grouped (gallery order: defaults, user, gradients)
    const firstGradient = bg.items.findIndex((i) => i.source === 'gradient');
    bg.items.splice(firstGradient === -1 ? bg.items.length : firstGradient, 0, ...added);

    renderGallery();
    selectBackground(added[added.length - 1].id);
    toast(added.length === 1 ? 'Image added' : added.length + ' images added');
  }

  /** Delete one of your images (after asking first). */
  async function deleteBackground(id) {
    const item = bg.items.find((i) => i.id === id);
    if (!item || !item.deletable) return;
    if (!confirm('Delete "' + item.name + '"?')) return;

    try {
      await idb.remove(id);
    } catch (e) {
      console.error(e);
      toast('Could not delete the image');
      return;
    }

    bg.items = bg.items.filter((i) => i.id !== id);
    if (bg.currentId === id) {
      const fallback = pickFallback(id);
      if (fallback) selectBackground(fallback.id);
    }
    renderGallery();
    // Release the Blob URL once the crossfade away from it has finished
    setTimeout(() => URL.revokeObjectURL(item.url), 2000);
    toast('Image deleted');
  }

  /** Clear custom IndexedDB wallpapers and restore the default theme background. */
  async function resetBackgroundToDefault() {
    const hasUserImages = bg.items.some((i) => i.source === 'user');
    if (hasUserImages && !confirm('Clear custom uploaded wallpapers and restore the default background?')) {
      return;
    }
    if (bg.dbReady) {
      try {
        await idb.clear();
      } catch (e) {
        console.warn('Could not clear custom backgrounds from IndexedDB:', e);
      }
    }
    const removed = bg.items.filter((i) => i.source === 'user');
    bg.items = bg.items.filter((i) => i.source !== 'user');
    removed.forEach((item) => {
      if (item.url) setTimeout(() => URL.revokeObjectURL(item.url), 2000);
    });
    const fallback = pickFallback();
    if (fallback) selectBackground(fallback.id);
    renderGallery();
    toast('Default background restored');
  }

  /** Reject if a promise takes longer than ms (guards against an IndexedDB that never answers). */
  function withTimeout(promise, ms) {
    return new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(new Error('Timed out')), ms);
      promise.then((v) => { clearTimeout(t); resolve(v); }, (e) => { clearTimeout(t); reject(e); });
    });
  }

  /**
   * Load every background source and show the saved (or a fallback) background.
   * Step 1 shows defaults and gradients straight away, so the screen is never empty.
   * Step 2 loads your images from IndexedDB and adds them to the gallery.
   */
  async function initBackgrounds() {
    const savedId = settings.backgroundId;
    const savedIsUserImage = typeof savedId === 'string' && savedId.indexOf('user:') === 0;

    // Step 1: built-in sources, available immediately
    bg.items = [].concat(defaultItems(), sceneItems(), gradientItems());
    const savedBuiltIn = bg.items.find((i) => i.id === savedId);
    if (savedBuiltIn) {
      selectBackground(savedBuiltIn.id);
    } else if (!savedIsUserImage) {
      const fallback = pickFallback();
      if (fallback) selectBackground(fallback.id);
    }
    renderGallery();

    // Step 2: your uploaded images
    let records = [];
    try {
      await withTimeout(idb.open(), 5000);
      bg.dbReady = true;
      records = await withTimeout(idb.getAll(), 5000);
    } catch (e) {
      console.warn('IndexedDB unavailable, custom backgrounds disabled:', e);
      bg.dbReady = false;
      els.storageNotice.hidden = false;
      els.addImageBtn.classList.add('disabled');
      els.fileInput.disabled = true;
    }
    records.sort((a, b) => (a.addedAt || 0) - (b.addedAt || 0));

    const userItems = records.map(userRecordToItem);
    const firstGradient = bg.items.findIndex((i) => i.source === 'gradient');
    bg.items.splice(firstGradient === -1 ? bg.items.length : firstGradient, 0, ...userItems);

    if (savedIsUserImage) {
      // The saved choice was one of your images; use it if it still exists
      const savedUser = bg.items.find((i) => i.id === savedId);
      const target = savedUser || pickFallback();
      if (target) selectBackground(target.id);
    }
    renderGallery();
  }

  /* ------------------------------------------------------------------------
     11. PANELS, SETTINGS FORM, KEYBOARD, DRAG & DROP
     ------------------------------------------------------------------------ */

  function syncFocusTaskUI() {
    if (!els.focusTaskBar) return;
    const text = settings.focusTask || '';
    const done = Boolean(settings.focusTaskDone);
    if (els.focusTaskInput && document.activeElement !== els.focusTaskInput) {
      els.focusTaskInput.value = text;
    }
    if (els.focusTaskDone) els.focusTaskDone.checked = done;
    els.focusTaskBar.classList.toggle('done', done);
    if (els.focusTaskClear) els.focusTaskClear.hidden = !text && !done;
    updatePurposeChipSelection();
  }

  function syncScratchpadUI() {
    if (!els.scratchpadPanel) return;
    const notes = settings.scratchpad || '';
    if (els.scratchpadInput && document.activeElement !== els.scratchpadInput) {
      els.scratchpadInput.value = notes;
    }
    if (els.scratchpadClear) els.scratchpadClear.hidden = !notes;
    if (els.scratchpadStatus) {
      els.scratchpadStatus.textContent = notes ? (notes.length + ' chars · Auto-saved') : 'Auto-saved';
    }
  }

  function toggleScratchpad(forceOpen) {
    if (!els.scratchpadPanel) return;
    const currentlyOpen = !els.scratchpadPanel.hidden;
    const nextOpen = typeof forceOpen === 'boolean' ? forceOpen : !currentlyOpen;
    if (nextOpen === currentlyOpen) return;

    if (nextOpen) {
      clearZenHide();
      closePanels();
      syncScratchpadUI();
      els.scratchpadPanel.hidden = false;
      if (els.openScratchpad) {
        els.openScratchpad.classList.add('active');
        els.openScratchpad.setAttribute('aria-expanded', 'true');
      }
      setTimeout(() => {
        if (els.scratchpadInput) {
          els.scratchpadInput.focus({ preventScroll: true });
          const len = els.scratchpadInput.value.length;
          try { els.scratchpadInput.setSelectionRange(len, len); } catch (_) {}
        }
      }, 30);
    } else {
      els.scratchpadPanel.hidden = true;
      if (els.openScratchpad) {
        els.openScratchpad.classList.remove('active');
        els.openScratchpad.setAttribute('aria-expanded', 'false');
      }
      syncZenMode();
    }
  }

  /** Build one tile per sound in AMBIENT_SOUNDS (toggle button + volume slider). */
  function buildAmbientGrid() {
    if (!els.ambientGrid) return;
    els.ambientGrid.textContent = '';
    const frag = document.createDocumentFragment();
    AMBIENT_CHANNELS.forEach((ch) => {
      const def = AMBIENT_SOUNDS[ch];
      const tile = document.createElement('div');
      tile.className = 'sound-tile';
      tile.dataset.ambientRow = ch;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'sound-toggle';
      btn.dataset.ambientMute = ch;
      btn.setAttribute('aria-pressed', 'false');
      btn.setAttribute('aria-label', 'Toggle ' + def.label);
      btn.innerHTML =
        '<span class="sound-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' + def.icon + '</svg></span>' +
        '<span class="sound-text"><span class="sound-name"></span><span class="sound-sub"></span></span>' +
        '<span class="sound-eq" aria-hidden="true"><i></i><i></i><i></i></span>';
      btn.querySelector('.sound-name').textContent = def.label;
      btn.querySelector('.sound-sub').textContent = def.sub;

      const slider = document.createElement('input');
      slider.type = 'range';
      slider.className = 'sound-slider';
      slider.min = '0';
      slider.max = '100';
      slider.step = '1';
      slider.value = '0';
      slider.dataset.ambientVol = ch;
      slider.setAttribute('aria-label', def.label + ' volume');

      tile.append(btn, slider);
      frag.appendChild(tile);
    });
    els.ambientGrid.appendChild(frag);

    els.ambientGrid.addEventListener('click', (e) => {
      const btn = e.target && e.target.closest ? e.target.closest('[data-ambient-mute]') : null;
      if (btn) toggleAmbientMute(btn.dataset.ambientMute);
    });
    els.ambientGrid.addEventListener('input', (e) => {
      const el = e.target;
      if (el && el.dataset && el.dataset.ambientVol) setAmbientChannelVolume(el.dataset.ambientVol, el.value);
    });
  }

  function syncAmbientUI() {
    if (!settings || !settings.ambient) return;
    let activeCount = 0;

    AMBIENT_CHANNELS.forEach((ch) => {
      const entry = settings.ambient[ch] || { volume: 0, muted: true };
      const pct = Math.round((entry.volume || 0) * 100);
      const isMuted = Boolean(entry.muted) || pct <= 0;
      const isPlaying = !isMuted;
      if (isPlaying) activeCount += 1;

      const tile = els.ambientGrid ? els.ambientGrid.querySelector('[data-ambient-row="' + ch + '"]') : null;
      if (!tile) return;
      const btn = tile.querySelector('.sound-toggle');
      const slider = tile.querySelector('.sound-slider');
      if (slider) {
        if (slider.value !== String(pct)) slider.value = String(pct);
        slider.style.setProperty('--val', pct + '%');
        slider.setAttribute('aria-valuetext', pct + '%');
      }
      if (btn) btn.setAttribute('aria-pressed', String(isPlaying));
      tile.classList.toggle('muted', isMuted);
      tile.classList.toggle('active', isPlaying);
    });

    const anyActive = activeCount > 0;
    if (els.ambientPanel) {
      els.ambientPanel.classList.toggle('needs-gesture', anyActive && ambientAudio.needsGesture);
    }
    if (els.openAmbient) {
      els.openAmbient.classList.toggle('playing', anyActive && !ambientAudio.needsGesture);
    }
    if (els.ambientMuteAll) {
      els.ambientMuteAll.hidden = !anyActive;
    }
    if (els.ambientStatus) {
      if (!anyActive) {
        els.ambientStatus.textContent = 'Muted';
      } else if (ambientAudio.needsGesture) {
        els.ambientStatus.textContent = 'Tap to resume';
      } else {
        els.ambientStatus.textContent = activeCount + ' active';
      }
    }
  }

  function toggleAmbient(forceOpen) {
    if (!els.ambientPanel) return;
    const currentlyOpen = !els.ambientPanel.hidden;
    const nextOpen = typeof forceOpen === 'boolean' ? forceOpen : !currentlyOpen;
    if (nextOpen === currentlyOpen) return;

    if (nextOpen) {
      clearZenHide();
      closePanels();
      syncAmbientUI();
      els.ambientPanel.hidden = false;
      if (els.openAmbient) {
        els.openAmbient.classList.add('active');
        els.openAmbient.setAttribute('aria-expanded', 'true');
      }
      if (ambientAudio.needsGesture) ambientAudio.sync(true);
      setTimeout(() => {
        const first = els.ambientGrid ? els.ambientGrid.querySelector('.sound-toggle') : null;
        if (first) first.focus({ preventScroll: true });
      }, 30);
    } else {
      els.ambientPanel.hidden = true;
      if (els.openAmbient) {
        els.openAmbient.classList.remove('active');
        els.openAmbient.setAttribute('aria-expanded', 'false');
      }
      syncZenMode();
    }
  }

  function setAmbientChannelVolume(ch, sliderVal) {
    if (!settings.ambient || !settings.ambient[ch]) return;
    const pct = clampInt(sliderVal, 0, 100, 0);
    settings.ambient[ch].volume = pct / 100;
    settings.ambient[ch].muted = pct === 0;
    saveSettings();
    ambientAudio.sync(true);
  }

  function toggleAmbientMute(ch) {
    if (!settings.ambient || !settings.ambient[ch]) return;
    const entry = settings.ambient[ch];
    if (entry.muted) {
      if (entry.volume <= 0) entry.volume = 0.45;
      entry.muted = false;
    } else {
      entry.muted = true;
    }
    saveSettings();
    ambientAudio.sync(true);
  }

  function muteAllAmbient() {
    if (!settings.ambient) return;
    AMBIENT_CHANNELS.forEach((ch) => {
      if (settings.ambient[ch]) settings.ambient[ch].muted = true;
    });
    saveSettings();
    ambientAudio.sync(true);
  }

  function openPanel(panel) {
    closePanels();
    panel.classList.add('open');
    panel.setAttribute('aria-hidden', 'false');
    els.scrim.classList.add('visible');
    clearZenHide();
    // Move focus into the panel once it is visible (it uses visibility for the transition)
    setTimeout(() => {
      const closeBtn = panel.querySelector('[data-close]');
      if (closeBtn) closeBtn.focus({ preventScroll: true });
    }, 50);
  }

  function closePanels() {
    document.querySelectorAll('.panel.open').forEach((p) => {
      p.classList.remove('open');
      p.setAttribute('aria-hidden', 'true');
    });
    els.scrim.classList.remove('visible');
    if (editingHistoryId) {
      editingHistoryId = null;
      renderHistory();
    }
    toggleScratchpad(false);
    toggleAmbient(false);
    syncZenMode();
  }

  function togglePanel(panel) {
    if (panel.classList.contains('open')) closePanels(); else openPanel(panel);
  }

  /** Apply the overlay darkness to the CSS variable and update the label. */
  function applyDim() {
    document.documentElement.style.setProperty('--dim', String(settings.dim));
    els.dimValue.textContent = Math.round(settings.dim * 100) + '%';
  }

  /** Build the visual Timer Style picker cards dynamically from TIMER_STYLES. */
  function buildStylePicker() {
    if (!els.stylePicker) return;
    els.stylePicker.textContent = '';

    const keys = Object.keys(TIMER_STYLES);
    const frag = document.createDocumentFragment();

    keys.forEach((id) => {
      const def = TIMER_STYLES[id];
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'style-card';
      card.dataset.style = id;
      card.setAttribute('role', 'radio');
      card.setAttribute('aria-checked', 'false');

      const preview = document.createElement('div');
      preview.className = 'style-preview';
      const previewOut = typeof def.preview === 'function' ? def.preview() : '';
      if (previewOut instanceof Node) {
        preview.appendChild(previewOut);
      } else {
        preview.innerHTML = String(previewOut || '');
      }

      const name = document.createElement('span');
      name.className = 'style-name';
      name.textContent = def.label || id;

      card.append(preview, name);
      card.addEventListener('click', () => setTimerStyle(id, true));
      frag.appendChild(card);
    });

    els.stylePicker.appendChild(frag);

    // Arrow key navigation inside the radiogroup
    els.stylePicker.addEventListener('keydown', (e) => {
      const idx = keys.indexOf(settings.timerStyle);
      if (idx === -1) return;
      let nextIdx = -1;
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') nextIdx = (idx + 1) % keys.length;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') nextIdx = (idx - 1 + keys.length) % keys.length;
      if (nextIdx === -1) return;
      e.preventDefault();
      const nextId = keys[nextIdx];
      setTimerStyle(nextId, true);
      const nextBtn = els.stylePicker.querySelector('[data-style="' + nextId + '"]');
      if (nextBtn) nextBtn.focus();
    });
  }

  /** Copy the current settings into the form controls. */
  /** Build the 12 visual font picker cards from TIMER_FONTS. */
  function buildFontPicker() {
    if (!els.fontPicker) return;
    els.fontPicker.innerHTML = '';
    const keys = Object.keys(TIMER_FONTS);

    keys.forEach((id) => {
      const def = TIMER_FONTS[id];
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'font-card';
      card.dataset.fontId = id;
      card.setAttribute('role', 'radio');
      card.setAttribute('aria-checked', 'false');

      const preview = document.createElement('span');
      preview.className = 'font-preview';
      preview.textContent = '12:24';
      preview.style.fontFamily = def.family;
      preview.style.fontWeight = String(def.weight || 400);
      preview.style.fontStyle = def.style || 'normal';
      preview.style.fontStretch = def.stretch || 'normal';
      preview.style.letterSpacing = def.letterSpacing || 'normal';

      const name = document.createElement('span');
      name.className = 'font-name';
      name.textContent = def.label;

      card.append(preview, name);
      card.addEventListener('click', () => setTimerFont(id, true));
      card.addEventListener('keydown', (e) => {
        if (e.key !== 'ArrowRight' && e.key !== 'ArrowDown' && e.key !== 'ArrowLeft' && e.key !== 'ArrowUp') return;
        e.preventDefault();
        const delta = (e.key === 'ArrowRight' || e.key === 'ArrowDown') ? 1 : -1;
        const nextIdx = (keys.indexOf(id) + delta + keys.length) % keys.length;
        const nextId = keys[nextIdx];
        setTimerFont(nextId, true);
        const nextBtn = els.fontPicker.querySelector('[data-font-id="' + nextId + '"]');
        if (nextBtn) nextBtn.focus();
      });

      els.fontPicker.appendChild(card);
    });
  }

  function updateFontPickerSelection(selectedId) {
    if (!els.fontPicker) return;
    Array.from(els.fontPicker.querySelectorAll('.font-card')).forEach((card) => {
      const active = card.dataset.fontId === selectedId;
      card.classList.toggle('selected', active);
      card.setAttribute('aria-checked', String(active));
    });
  }

  function setWeatherEffect(id, save) {
    if (!WEATHER_EFFECTS[id]) id = 'none';
    if (save) {
      settings.weatherEffect = id;
      saveSettings();
    }
    updateWeatherPickerSelection(id);
    weatherOverlay.setEffect(id);
  }

  function buildWeatherPicker() {
    if (!els.weatherPicker) return;
    els.weatherPicker.innerHTML = '';
    const keys = Object.keys(WEATHER_EFFECTS);

    keys.forEach((id) => {
      const def = WEATHER_EFFECTS[id];
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'weather-chip';
      chip.dataset.weather = id;
      chip.setAttribute('role', 'radio');
      chip.setAttribute('aria-checked', 'false');

      const icon = document.createElement('span');
      icon.className = 'weather-chip-icon';
      icon.setAttribute('aria-hidden', 'true');
      icon.textContent = def.icon;

      const label = document.createElement('span');
      label.className = 'weather-chip-label';
      label.textContent = def.label;

      chip.append(icon, label);
      chip.addEventListener('click', () => setWeatherEffect(id, true));
      chip.addEventListener('keydown', (e) => {
        if (e.key !== 'ArrowRight' && e.key !== 'ArrowDown' && e.key !== 'ArrowLeft' && e.key !== 'ArrowUp') return;
        e.preventDefault();
        const delta = (e.key === 'ArrowRight' || e.key === 'ArrowDown') ? 1 : -1;
        const nextIdx = (keys.indexOf(id) + delta + keys.length) % keys.length;
        const nextId = keys[nextIdx];
        setWeatherEffect(nextId, true);
        const nextBtn = els.weatherPicker.querySelector('[data-weather="' + nextId + '"]');
        if (nextBtn) nextBtn.focus();
      });

      els.weatherPicker.appendChild(chip);
    });
  }

  function updateWeatherPickerSelection(selectedId) {
    if (!els.weatherPicker) return;
    Array.from(els.weatherPicker.querySelectorAll('.weather-chip')).forEach((chip) => {
      const active = chip.dataset.weather === selectedId;
      chip.classList.toggle('selected', active);
      chip.setAttribute('aria-checked', String(active));
    });
  }

  function setChimeSound(id, preview) {
    if (!CHIME_SOUNDS[id]) id = DEFAULT_SETTINGS.chimeSound;
    settings.chimeSound = id;
    saveSettings();
    updateChimePickerSelection(id);
    if (preview) sound.chime(true);
  }

  function buildChimePicker() {
    if (!els.chimePicker) return;
    els.chimePicker.innerHTML = '';
    const keys = Object.keys(CHIME_SOUNDS);

    keys.forEach((id) => {
      const def = CHIME_SOUNDS[id];
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'weather-chip chime-chip';
      chip.dataset.chime = id;
      chip.setAttribute('role', 'radio');
      chip.setAttribute('aria-checked', 'false');

      const icon = document.createElement('span');
      icon.className = 'weather-chip-icon';
      icon.setAttribute('aria-hidden', 'true');
      icon.textContent = def.icon;

      const label = document.createElement('span');
      label.className = 'weather-chip-label';
      label.textContent = def.label;

      chip.append(icon, label);
      chip.addEventListener('click', () => setChimeSound(id, true));
      chip.addEventListener('keydown', (e) => {
        if (e.key !== 'ArrowRight' && e.key !== 'ArrowDown' && e.key !== 'ArrowLeft' && e.key !== 'ArrowUp') return;
        e.preventDefault();
        const delta = (e.key === 'ArrowRight' || e.key === 'ArrowDown') ? 1 : -1;
        const nextIdx = (keys.indexOf(id) + delta + keys.length) % keys.length;
        const nextId = keys[nextIdx];
        setChimeSound(nextId, true);
        const nextBtn = els.chimePicker.querySelector('[data-chime="' + nextId + '"]');
        if (nextBtn) nextBtn.focus();
      });

      els.chimePicker.appendChild(chip);
    });
  }

  function updateChimePickerSelection(selectedId) {
    if (!els.chimePicker) return;
    Array.from(els.chimePicker.querySelectorAll('.chime-chip')).forEach((chip) => {
      const active = chip.dataset.chime === selectedId;
      chip.classList.toggle('selected', active);
      chip.setAttribute('aria-checked', String(active));
    });
  }

  function setMoodTheme(id, applyBg) {
    const key = MOOD_THEMES[id] ? id : DEFAULT_SETTINGS.moodTheme;
    const def = MOOD_THEMES[key];
    const rootStyle = document.documentElement.style;
    rootStyle.setProperty('--theme-accent-focus', def.accents.focus);
    rootStyle.setProperty('--theme-accent-short', def.accents.short);
    rootStyle.setProperty('--theme-accent-long', def.accents.long);
    rootStyle.setProperty('--theme-accent-flow', def.accents.flow);
    rootStyle.setProperty('--theme-halo', def.accents.halo);
    document.body.dataset.moodTheme = key;

    if (applyBg) {
      settings.moodTheme = key;
      saveSettings();
      if (bg.items.length) {
        selectBackground(def.gradientId);
      }
    }
    updateThemePickerSelection(key);
    updateSpacesSelection();
  }

  function buildThemePicker() {
    if (!els.themePicker) return;
    els.themePicker.innerHTML = '';
    const keys = Object.keys(MOOD_THEMES);

    keys.forEach((id) => {
      const def = MOOD_THEMES[id];
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'theme-chip';
      chip.dataset.theme = id;
      chip.setAttribute('role', 'radio');
      chip.setAttribute('aria-checked', 'false');

      const swatch = document.createElement('span');
      swatch.className = 'theme-swatch';
      swatch.setAttribute('aria-hidden', 'true');
      swatch.style.background = def.swatch;

      const dot = document.createElement('span');
      dot.className = 'theme-swatch-dot';
      dot.style.background = def.accents.focus;
      swatch.appendChild(dot);

      const label = document.createElement('span');
      label.className = 'theme-chip-label';
      label.textContent = def.label;

      chip.append(swatch, label);
      chip.addEventListener('click', () => setMoodTheme(id, true));
      chip.addEventListener('keydown', (e) => {
        if (e.key !== 'ArrowRight' && e.key !== 'ArrowDown' && e.key !== 'ArrowLeft' && e.key !== 'ArrowUp') return;
        e.preventDefault();
        const delta = (e.key === 'ArrowRight' || e.key === 'ArrowDown') ? 1 : -1;
        const nextIdx = (keys.indexOf(id) + delta + keys.length) % keys.length;
        const nextId = keys[nextIdx];
        setMoodTheme(nextId, true);
        const nextBtn = els.themePicker.querySelector('[data-theme="' + nextId + '"]');
        if (nextBtn) nextBtn.focus();
      });

      els.themePicker.appendChild(chip);
    });
  }

  function updateThemePickerSelection(selectedId) {
    if (!els.themePicker) return;
    Array.from(els.themePicker.querySelectorAll('.theme-chip')).forEach((chip) => {
      const active = chip.dataset.theme === selectedId;
      chip.classList.toggle('selected', active);
      chip.setAttribute('aria-checked', String(active));
    });
  }

  function populateForm() {
    els.focusMin.value = settings.durations.focus;
    els.shortMin.value = settings.durations.short;
    els.longMin.value = settings.durations.long;
    els.longInterval.value = settings.longBreakInterval;
    els.minStreakMin.value = settings.minStreakMinutes;
    els.autoStartBreaks.checked = settings.autoStartBreaks;
    els.autoStartFocus.checked = settings.autoStartFocus;
    if (els.breathingToggle) els.breathingToggle.checked = Boolean(settings.breathingGuide);
    if (els.zenModeToggle) els.zenModeToggle.checked = Boolean(settings.zenMode);
    els.soundEnabled.checked = settings.soundEnabled;
    els.volume.value = Math.round(settings.volume * 100);
    els.volumeValue.textContent = Math.round(settings.volume * 100) + '%';
    els.notifications.checked = settings.notifications;
    if (els.userNameInput) els.userNameInput.value = settings.userName || '';
    if (els.quotesEnabled) els.quotesEnabled.checked = Boolean(settings.quotesEnabled);
    els.dim.value = Math.round(settings.dim * 100);
    applyDim();
    updateStylePickerSelection(settings.timerStyle);
    updateFontPickerSelection(settings.timerFont);
    updateWeatherPickerSelection(settings.weatherEffect);
    updateChimePickerSelection(settings.chimeSound);
    updateThemePickerSelection(settings.moodTheme);
    updateGradePickerSelection();
    applyGrade();
    syncFocusTaskUI();
    syncScratchpadUI();
    syncAmbientUI();
    syncQuoteUI();
    syncBreathingGuide();
    updateGreetingClock();
  }

  function bindSettingsForm() {
    // Durations: a change applies right away if the timer is idle in that mode
    [['focusMin', 'focus'], ['shortMin', 'short'], ['longMin', 'long']].forEach(([key, mode]) => {
      els[key].addEventListener('change', () => {
        const v = clampInt(els[key].value, 1, 180, settings.durations[mode]);
        els[key].value = v;
        settings.durations[mode] = v;
        saveSettings();
        if (mode === timer.mode && isIdle()) reset();
      });
    });

    els.longInterval.addEventListener('change', () => {
      settings.longBreakInterval = clampInt(els.longInterval.value, 2, 12, settings.longBreakInterval);
      els.longInterval.value = settings.longBreakInterval;
      saveSettings();
      render();
    });

    els.minStreakMin.addEventListener('change', () => {
      settings.minStreakMinutes = clampInt(els.minStreakMin.value, 1, 180, settings.minStreakMinutes);
      els.minStreakMin.value = settings.minStreakMinutes;
      saveSettings();
      render();
      renderWeekChart();
    });

    // Simple on/off switches
    ['autoStartBreaks', 'autoStartFocus', 'soundEnabled'].forEach((key) => {
      els[key].addEventListener('change', () => {
        settings[key] = els[key].checked;
        saveSettings();
      });
    });

    if (els.breathingToggle) {
      els.breathingToggle.addEventListener('change', () => {
        settings.breathingGuide = Boolean(els.breathingToggle.checked);
        saveSettings();
        syncBreathingGuide();
      });
    }

    if (els.zenModeToggle) {
      els.zenModeToggle.addEventListener('change', () => {
        settings.zenMode = Boolean(els.zenModeToggle.checked);
        saveSettings();
        syncZenMode();
      });
    }

    if (els.userNameInput) {
      els.userNameInput.addEventListener('input', () => {
        settings.userName = els.userNameInput.value.trim().slice(0, 32);
        saveSettings();
        updateGreetingClock();
      });
    }

    if (els.quotesEnabled) {
      els.quotesEnabled.addEventListener('change', () => {
        settings.quotesEnabled = Boolean(els.quotesEnabled.checked);
        saveSettings();
        syncQuoteUI();
      });
    }

    // Notifications need the browser's permission first
    els.notifications.addEventListener('change', () => {
      if (!els.notifications.checked) {
        settings.notifications = false;
        saveSettings();
        return;
      }
      requestNotificationPermission().then((ok) => {
        settings.notifications = ok;
        els.notifications.checked = ok;
        saveSettings();
      });
    });

    els.volume.addEventListener('input', () => {
      settings.volume = clampNum(els.volume.value / 100, 0, 1, settings.volume);
      els.volumeValue.textContent = Math.round(settings.volume * 100) + '%';
      saveSettings();
    });

    els.dim.addEventListener('input', () => {
      settings.dim = clampNum(els.dim.value / 100, 0, 0.85, settings.dim);
      applyDim();
      saveSettings();
    });

    if (els.resetBackgroundBtn) {
      els.resetBackgroundBtn.addEventListener('click', resetBackgroundToDefault);
    }

    els.testSound.addEventListener('click', () => sound.chime(true));

    els.resetCount.addEventListener('click', () => {
      settings.completedFocus = 0;
      saveSettings();
      render();
      toast("Today's session count was reset");
    });

    els.restoreDefaults.addEventListener('click', () => {
      if (!confirm('Restore default settings? (Your backgrounds and streak stats are kept.)')) return;
      const keep = {
        mode: settings.mode,
        backgroundId: settings.backgroundId,
        completedFocus: settings.completedFocus,
        statsDate: settings.statsDate,
        currentStreak: settings.currentStreak,
        longestStreak: settings.longestStreak,
        dailyFocusMinutes: Object.assign({}, settings.dailyFocusMinutes),
        qualifiedDays: Object.assign({}, settings.qualifiedDays),
        focusTask: settings.focusTask,
        focusTaskDone: settings.focusTaskDone,
        hiddenPurposes: Array.isArray(settings.hiddenPurposes) ? settings.hiddenPurposes.slice() : [],
        historyFilter: settings.historyFilter,
        scratchpad: settings.scratchpad,
        userName: settings.userName
      };
      const freshAmbient = {};
      AMBIENT_CHANNELS.forEach((ch) => {
        freshAmbient[ch] = Object.assign({}, DEFAULT_SETTINGS.ambient[ch]);
      });
      settings = Object.assign({}, DEFAULT_SETTINGS, {
        durations: Object.assign({}, DEFAULT_SETTINGS.durations),
        ambient: freshAmbient
      }, keep);
      recalculateStreak(settings);
      saveSettings();
      populateForm();
      setMoodTheme(settings.moodTheme, false);
      setTimerStyle(settings.timerStyle, false);
      setTimerFont(settings.timerFont, false);
      setWeatherEffect(settings.weatherEffect, false);
      updateChimePickerSelection(settings.chimeSound);
      ambientAudio.sync(false);
      syncZenMode();
      renderPurposeChips();
      renderHistory();
      if (isIdle()) reset(); else render();
      toast('Defaults restored');
    });
  }

  function toggleFullscreen() {
    if (!document.fullscreenElement) {
      const req = document.documentElement.requestFullscreen;
      if (req) req.call(document.documentElement).catch(() => {});
    } else if (document.exitFullscreen) {
      document.exitFullscreen().catch(() => {});
    }
  }

  function isEditableTarget(el) {
    if (!el) return false;
    const tag = el.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || Boolean(el.isContentEditable);
  }

  function bindKeyboard() {
    document.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
      const t = e.target;
      if (e.key === 'Escape') {
        if (isEditableTarget(t) && typeof t.blur === 'function') t.blur();
        closePanels();
        return;
      }
      // Leave shortcuts alone while typing inside inputs/textareas or working inside panels
      if (isEditableTarget(t) || isEditableTarget(document.activeElement)) return;
      if (t && t.closest && (t.closest('.panel') || t.closest('.scratchpad') || t.closest('.ambient-popover'))) return;

      if (e.key === ' ' || e.code === 'Space') {
        e.preventDefault(); // stop page scroll / button activation
        if (document.activeElement && document.activeElement.tagName === 'BUTTON' &&
          typeof document.activeElement.blur === 'function') {
          document.activeElement.blur();
        }
        toggleStartPause();
        return;
      }

      switch (e.key) {
        case 'r': case 'R': reset(); break;
        case '1': switchModeFromUI('focus'); break;
        case '2': switchModeFromUI('short'); break;
        case '3': switchModeFromUI('long'); break;
        case '4': switchModeFromUI('flow'); break;
        case 'f': case 'F': toggleFullscreen(); break;
        case 's': case 'S': togglePanel(els.settingsPanel); break;
        case 'b': case 'B': togglePanel(els.backgroundsPanel); break;
        case 'g': case 'G': togglePanel(els.gardenPanel); break;
        case 'h': case 'H': togglePanel(els.historyPanel); break;
        case 'n': case 'N': toggleScratchpad(); break;
        case 'a': case 'A': toggleAmbient(); break;
      }
    });

    // A focused button would also "click" on Space keyup, which would toggle the timer twice
    document.addEventListener('keyup', (e) => {
      const t = e.target;
      if ((e.key === ' ' || e.code === 'Space') && t && t.tagName === 'BUTTON' && t.closest &&
        !t.closest('.panel') && !t.closest('.scratchpad') && !t.closest('.ambient-popover')) {
        e.preventDefault();
      }
    });
  }

  /** Let you drop image files anywhere on the page. */
  function bindDragAndDrop() {
    let dragTimer = null;
    const hasFiles = (e) => e.dataTransfer && Array.prototype.indexOf.call(e.dataTransfer.types || [], 'Files') !== -1;

    document.addEventListener('dragover', (e) => {
      if (!hasFiles(e)) return;
      e.preventDefault(); // required so a drop is allowed
      e.dataTransfer.dropEffect = 'copy';
      document.body.classList.add('dragging');
      clearTimeout(dragTimer);
      dragTimer = setTimeout(() => document.body.classList.remove('dragging'), 150);
    });

    document.addEventListener('drop', (e) => {
      if (!hasFiles(e)) return;
      e.preventDefault(); // otherwise the browser would open the image file
      document.body.classList.remove('dragging');
      addFiles(e.dataTransfer.files);
    });
  }

  /* ------------------------------------------------------------------------
     12. INIT
     ------------------------------------------------------------------------ */

  function cacheElements() {
    [
      'greetingBar', 'liveClock', 'greetingText',
      'quoteBar', 'quoteText',
      'breathingGuide', 'breathingRing', 'breathingPhase',
      'weatherCanvas', 'weatherPicker', 'chimePicker', 'themePicker',
      'modesNav', 'modeIndicator',
      'timerStage', 'progressWrap', 'progressBar', 'startBtn', 'finishFlowBtn', 'resetBtn', 'status', 'finishEstimate', 'scrim', 'toast',
      'streakBadge', 'streakCount', 'streakDetail',
      'focusTaskBar', 'focusTaskDone', 'focusTaskInput', 'focusTaskClear', 'purposeChips',
      'openAmbient', 'ambientPanel', 'ambientStatus', 'ambientMuteAll', 'ambientClose', 'ambientGrid',
      'liveDate', 'greetingPill', 'statusText', 'cycleDots', 'startLabel', 'gradePicker',
      'sceneCanvas', 'galleryScenes', 'scenesSection', 'spacesSection', 'spacesGrid',
      'openScratchpad', 'scratchpadPanel', 'scratchpadInput', 'scratchpadStatus', 'scratchpadClear', 'scratchpadClose',
      'openSettings', 'openBackgrounds', 'openGarden', 'openHistory', 'toggleFullscreen',
      'settingsPanel', 'backgroundsPanel', 'gardenPanel', 'historyPanel', 'stylePicker', 'fontPicker',
      'historyFilters', 'historyTotalSummary', 'historySubjectPills', 'historySubjectsEmpty', 'historyList', 'historyListEmpty',
      'gardenTotalTrees', 'gardenTotalMinutes', 'gardenCurrentStage',
      'gardenWeekTotal', 'gardenWeekChart',
      'gardenStageVisual', 'gardenStageTitle', 'gardenStageSteps',
      'gardenProgressBar', 'gardenProgressText', 'gardenBed', 'gardenBedCount',
      'gardenBedTrees', 'gardenBedEmpty', 'gardenSpeciesPicker', 'gardenSpeciesHint',
      'gardenTreeNote', 'gardenStrictMode', 'gardenTreeDetail', 'gardenDetailIcon', 'gardenDetailSpecies',
      'gardenDetailSub', 'gardenDetailDelete', 'gardenDetailClose', 'gardenDetailNoteInput', 'gardenDetailSaveNote',
      'exportBackupBtn', 'importBackupBtn', 'importBackupInput',
      'resetGardenBtn',
      'focusMin', 'shortMin', 'longMin', 'longInterval', 'minStreakMin',
      'autoStartBreaks', 'autoStartFocus', 'breathingToggle', 'zenModeToggle',
      'soundEnabled', 'notifications', 'userNameInput', 'quotesEnabled',
      'volume', 'volumeValue', 'dim', 'dimValue', 'resetBackgroundBtn', 'testSound', 'resetCount', 'restoreDefaults',
      'fileInput', 'addImageBtn', 'storageNotice',
      'galleryUser', 'galleryDefault', 'galleryGradients', 'userEmpty', 'defaultEmpty'
    ].forEach((id) => { els[id] = document.getElementById(id); });
    els.modeButtons = Array.from(document.querySelectorAll('.mode-btn'));
    bg.layers = [$('#bgA'), $('#bgB')];
  }

  function bindMainControls() {
    els.startBtn.addEventListener('click', toggleStartPause);
    if (els.finishFlowBtn) els.finishFlowBtn.addEventListener('click', finishFlow);
    els.resetBtn.addEventListener('click', reset);
    if (els.quoteBar) els.quoteBar.addEventListener('click', () => cycleQuote(true));
    els.modeButtons.forEach((btn) => {
      btn.addEventListener('click', () => switchModeFromUI(btn.dataset.mode));
    });
    window.addEventListener('resize', () => updateModeIndicator(true));
    if (typeof ResizeObserver === 'function' && els.modesNav) {
      const modesResizeObserver = new ResizeObserver(() => updateModeIndicator(true));
      modesResizeObserver.observe(els.modesNav);
    }
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => updateModeIndicator(true));
    }

    els.openSettings.addEventListener('click', () => togglePanel(els.settingsPanel));
    els.openBackgrounds.addEventListener('click', () => togglePanel(els.backgroundsPanel));
    els.openGarden.addEventListener('click', () => togglePanel(els.gardenPanel));
    if (els.openHistory) els.openHistory.addEventListener('click', () => togglePanel(els.historyPanel));
    if (els.streakBadge) {
      els.streakBadge.addEventListener('click', () => togglePanel(els.historyPanel));
      els.streakBadge.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ' || e.code === 'Space') {
          e.preventDefault();
          e.stopPropagation();
          togglePanel(els.historyPanel);
        }
      });
    }
    if (els.historyFilters) {
      els.historyFilters.addEventListener('click', (e) => {
        const btn = e.target && e.target.closest ? e.target.closest('.history-filter-btn') : null;
        if (!btn) return;
        const nextFilter = btn.dataset.filter;
        if (nextFilter !== 'today' && nextFilter !== '7days' && nextFilter !== 'all') return;
        settings.historyFilter = nextFilter;
        editingHistoryId = null;
        saveSettings();
        renderHistory();
      });
    }
    if (els.openScratchpad) els.openScratchpad.addEventListener('click', () => toggleScratchpad());
    if (els.openAmbient) els.openAmbient.addEventListener('click', () => toggleAmbient());
    els.toggleFullscreen.addEventListener('click', toggleFullscreen);
    els.scrim.addEventListener('click', closePanels);
    document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', closePanels));

    if (els.ambientClose) {
      els.ambientClose.addEventListener('click', () => toggleAmbient(false));
    }
    if (els.ambientMuteAll) {
      els.ambientMuteAll.addEventListener('click', muteAllAmbient);
    }

    if (els.focusTaskInput) {
      els.focusTaskInput.addEventListener('input', () => {
        settings.focusTask = els.focusTaskInput.value.slice(0, 80);
        saveSettings();
        syncFocusTaskUI();
      });
      els.focusTaskInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          els.focusTaskInput.blur();
        }
      });
    }
    if (els.focusTaskDone) {
      els.focusTaskDone.addEventListener('change', () => {
        settings.focusTaskDone = Boolean(els.focusTaskDone.checked);
        saveSettings();
        syncFocusTaskUI();
      });
    }
    if (els.focusTaskClear) {
      els.focusTaskClear.addEventListener('click', () => {
        settings.focusTask = '';
        settings.focusTaskDone = false;
        saveSettings();
        syncFocusTaskUI();
        if (els.focusTaskInput) els.focusTaskInput.focus();
      });
    }

    if (els.scratchpadClose) {
      els.scratchpadClose.addEventListener('click', () => toggleScratchpad(false));
    }
    if (els.scratchpadInput) {
      els.scratchpadInput.addEventListener('input', () => {
        settings.scratchpad = els.scratchpadInput.value.slice(0, 10000);
        saveSettings();
        syncScratchpadUI();
      });
    }
    if (els.scratchpadClear) {
      els.scratchpadClear.addEventListener('click', () => {
        settings.scratchpad = '';
        saveSettings();
        syncScratchpadUI();
        if (els.scratchpadInput) els.scratchpadInput.focus();
      });
    }

    if (els.resetGardenBtn) {
      els.resetGardenBtn.addEventListener('click', () => {
        if (!confirm('Reset all garden trees and focus progress? (Streak and settings will be kept)')) return;
        garden = sanitizeGarden(DEFAULT_GARDEN);
        selectedTreeId = null;
        try { localStorage.removeItem(GARDEN_STORAGE_KEY); } catch (_) {}
        saveGarden();
        renderGarden(false);
        toast('Garden reset');
      });
    }

    if (els.gardenTreeNote) {
      els.gardenTreeNote.addEventListener('input', () => {
        if (!garden) return;
        garden.currentNote = els.gardenTreeNote.value.slice(0, 80);
        saveGarden();
      });
    }

    if (els.gardenStrictMode) {
      els.gardenStrictMode.addEventListener('change', () => {
        if (!garden) return;
        garden.strictMode = Boolean(els.gardenStrictMode.checked);
        saveGarden();
        toast(garden.strictMode ? 'Strict Mode enabled' : 'Strict Mode disabled');
      });
    }

    if (els.gardenDetailDelete) {
      els.gardenDetailDelete.addEventListener('click', () => {
        if (!garden || !selectedTreeId) return;
        const idx = garden.trees.findIndex((t) => t.id === selectedTreeId);
        if (idx === -1) return;
        const removed = garden.trees[idx];
        garden.trees.splice(idx, 1);
        if (!removed.withered) {
          garden.totalFocusMinutes = Math.max(0, (garden.totalFocusMinutes || 0) - (Number(removed.minutes) || 0));
        }
        selectedTreeId = null;
        saveGarden();
        renderGarden(false);
        toast('Tree deleted');
      });
    }

    if (els.gardenDetailClose) {
      els.gardenDetailClose.addEventListener('click', () => {
        selectedTreeId = null;
        renderGarden(false);
      });
    }

    function saveSelectedTreeNote() {
      if (!garden || !selectedTreeId) return;
      const tree = garden.trees.find((t) => t.id === selectedTreeId);
      if (!tree) return;
      tree.note = (els.gardenDetailNoteInput.value || '').trim().slice(0, 80);
      saveGarden();
      renderGarden(false);
      toast('Tree note saved');
    }

    if (els.gardenDetailSaveNote) {
      els.gardenDetailSaveNote.addEventListener('click', saveSelectedTreeNote);
    }
    if (els.gardenDetailNoteInput) {
      els.gardenDetailNoteInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          saveSelectedTreeNote();
        }
      });
    }

    els.exportBackupBtn.addEventListener('click', exportBackup);
    els.importBackupBtn.addEventListener('click', () => els.importBackupInput.click());
    els.importBackupInput.addEventListener('change', () => {
      const f = els.importBackupInput.files && els.importBackupInput.files[0];
      importBackup(f).finally(() => { els.importBackupInput.value = ''; });
    });

    els.fileInput.addEventListener('change', () => {
      addFiles(els.fileInput.files).finally(() => { els.fileInput.value = ''; });
    });

    // When returning to the tab or un-minimizing the browser window, sync wall-clock time immediately
    const onWake = () => {
      if (document.hidden) return;
      updateGreetingClock();
      if (timer.running) tick();
      else render();
    };
    document.addEventListener('visibilitychange', onWake);
    window.addEventListener('focus', onWake);
    window.addEventListener('pageshow', onWake);

    // Warn before closing the tab in the middle of a session
    window.addEventListener('beforeunload', (e) => {
      if (timer.running) {
        e.preventDefault();
        e.returnValue = '';
      }
    });
  }

  function registerServiceWorker() {
    if (!('serviceWorker' in navigator)) return;
    const isSecureHost =
      location.protocol === 'https:' ||
      location.hostname === 'localhost' ||
      location.hostname === '127.0.0.1';
    if (!isSecureHost) return;
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch((err) => {
        console.warn('Service worker registration skipped:', err);
      });
    });
  }

  function init() {
    settings = loadSettings();
    garden = loadGarden();
    historyLog = loadHistory();
    cacheElements();
    weatherOverlay.init(els.weatherCanvas);
    if (window.FocusScenes && els.sceneCanvas) {
      try {
        sceneEngine = window.FocusScenes.create(els.sceneCanvas);
      } catch (e) {
        console.warn('Living scenes unavailable:', e);
        sceneEngine = null;
      }
    }
    buildAmbientGrid();
    buildSpaces();
    buildStylePicker();
    buildFontPicker();
    buildSpeciesPicker();
    buildWeatherPicker();
    buildChimePicker();
    buildThemePicker();
    buildGradePicker();
    applyGrade();
    populateForm();
    bindMainControls();
    bindSettingsForm();
    bindKeyboard();
    bindZenActivity();
    bindDragAndDrop();
    setMoodTheme(settings.moodTheme, false);
    setTimerStyle(settings.timerStyle, false);
    setTimerFont(settings.timerFont, false);
    setWeatherEffect(settings.weatherEffect, false);
    ambientAudio.sync(false);
    setMode(settings.mode, false);
    syncQuoteUI();
    updateGreetingClock();
    renderPurposeChips();
    renderHistory();
    renderGarden(false);
    initBackgrounds();
    requestAnimationFrame(() => updateModeIndicator(true));
    setInterval(() => { if (!document.hidden) updateGreetingClock(); }, 1000);
    setInterval(() => { if (!timer.running && !document.hidden) render(); }, 15000);
    registerServiceWorker();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
