/* The themes that come with Hakobune, in the same CSS format as themes of your own (see theme.js): each could be written, or
   copied and changed, in New theme. The first is the one a new install starts with. Hakobune and Cyberpunk take the colours of
   hollow.men; Sumi, Yoru and Tsubaki started from Meridian, Nightwalker and Midnight Magenta, free themes of qui
   (github.com/autobrr/qui, by autobrr). */
const BUILT_THEMES = [
  { id: "hakobune", css: `/* @name: Hakobune */
:root {
  --background: #07060d;
  --foreground: #eef0ff;
  --card: #0e0c17;
  --sidebar: #07060d;
  --primary: #a5b4ff;
  --primary-foreground: #07060d;
  --muted: rgba(160, 170, 255, .07);
  --muted-foreground: #bcc3ea;
  --accent: rgba(160, 170, 255, .13);
  --border: rgba(160, 170, 255, .26);
  --destructive: #ff5c7c;
  --success: #3dff8a;
  --chart-1: #a5b4ff;
  --chart-2: #ff8ad8;
  --chart-3: #2ccfb4;
  --chart-4: #ffd98a;
  --chart-5: #7fb8ff;
  --radius: .375rem;
  --iris: linear-gradient(115deg, #2ef2d0, #7fb8ff, #a99bff, #ff8ad8, #ffd98a, #2ef2d0, #7fb8ff, #a99bff, #ff8ad8, #ffd98a, #2ef2d0);
}
` },
  { id: "washi", css: `/* @name: Washi */
:root {
  --background: #f5f0e6;
  --foreground: #29241f;
  --card: #fdfaf3;
  --sidebar: #f5f0e6;
  --primary: #34508f;
  --primary-foreground: #ffffff;
  --muted: rgba(70, 55, 35, .06);
  --muted-foreground: #645a4e;
  --accent: rgba(70, 55, 35, .1);
  --border: rgba(70, 55, 35, .24);
  --destructive: #b3261e;
  --success: #2f6b3a;
  --chart-1: #34508f;
  --chart-2: #b04a2f;
  --chart-3: #2f7d74;
  --chart-4: #a87412;
  --chart-5: #7d4a86;
  --radius: .375rem;
  --iris: linear-gradient(115deg, #1f6b66, #34508f, #6a4490, #a8324f, #96560c, #1f6b66, #34508f, #6a4490, #a8324f, #96560c, #1f6b66);
  --on-iris: #ffffff;
}
` },
  { id: "sumi", css: `/* @name: Sumi */
:root {
  --background: #111112;
  --foreground: #e8e8ea;
  --card: #19191b;
  --sidebar: #111112;
  --primary: #8fb4ff;
  --primary-foreground: #0b0f18;
  --muted: rgba(255, 255, 255, .06);
  --muted-foreground: #a8a8ae;
  --accent: rgba(255, 255, 255, .1);
  --border: rgba(255, 255, 255, .15);
  --destructive: #ff8078;
  --success: #5fd68a;
  --chart-1: #b79cff;
  --chart-2: #8fb4ff;
  --chart-3: #5fd68a;
  --chart-4: #f0b04a;
  --chart-5: #ff8078;
  --radius: .375rem;
  --iris: linear-gradient(115deg, #8fb4ff, #c4d6ff, #eceff6, #c4d6ff, #8fb4ff, #c4d6ff, #eceff6, #c4d6ff, #8fb4ff);
}
` },
  { id: "yoru", css: `/* @name: Yoru */
:root {
  --background: #2a2f39;
  --foreground: #e4eaf3;
  --card: #323843;
  --sidebar: #2a2f39;
  --primary: #8ab6ff;
  --primary-foreground: #111827;
  --muted: rgba(150, 180, 230, .09);
  --muted-foreground: #adb9cb;
  --accent: rgba(150, 180, 230, .16);
  --border: rgba(150, 180, 230, .28);
  --destructive: #ff8b85;
  --success: #6fdc98;
  --chart-1: #c39bff;
  --chart-2: #8ab6ff;
  --chart-3: #6fdc98;
  --chart-4: #f3c14e;
  --chart-5: #ff8b85;
  --radius: .375rem;
  --iris: linear-gradient(115deg, #8ab6ff, #8ce0e6, #a4ecc4, #c7b4ff, #8ab6ff, #8ce0e6, #a4ecc4, #c7b4ff, #8ab6ff);
}
` },
  { id: "tsubaki", css: `/* @name: Tsubaki */
:root {
  --background: #0e1a24;
  --foreground: #f4f6f9;
  --card: #17203a;
  --sidebar: #0e1a24;
  --primary: #ff7ab5;
  --primary-foreground: #1c0714;
  --muted: rgba(255, 140, 190, .08);
  --muted-foreground: #c3ccd6;
  --accent: rgba(255, 122, 181, .16);
  --border: rgba(255, 150, 200, .27);
  --destructive: #ff6b6b;
  --success: #5fd08a;
  --chart-1: #ff7ab5;
  --chart-2: #4cc3e6;
  --chart-3: #b06be0;
  --chart-4: #ffc2dc;
  --chart-5: #d5dbe2;
  --radius: .375rem;
  --iris: linear-gradient(115deg, #ff7ab5, #ffb3d3, #c9a6ff, #6fd0f0, #ff7ab5, #ffb3d3, #c9a6ff, #6fd0f0, #ff7ab5);
}
` },
  { id: "cyberpunk", css: `/* @name: Cyberpunk */
:root {
  --background: #07050c;
  --foreground: #f3edc0;
  --card: #0e0a15;
  --sidebar: #07050c;
  --primary: #fcee0a;
  --primary-foreground: #07050c;
  --muted: #15101e;
  --muted-foreground: #a79f73;
  --accent: #1d1628;
  --border: rgba(252, 238, 10, .3);
  --ring: #ff2bd6;
  --destructive: #ff3b5c;
  --success: #3dff8a;
  --chart-1: #fcee0a;
  --chart-2: #ff2bd6;
  --chart-3: #7fe9ff;
  --chart-4: #3dff8a;
  --chart-5: #ffb020;
  --radius: 0px;
  --iris: linear-gradient(115deg, #fcee0a, #ffb020, #ff5fdf, #7fe9ff, #fcee0a, #ffb020, #ff5fdf, #7fe9ff, #fcee0a);
}
` }
];
