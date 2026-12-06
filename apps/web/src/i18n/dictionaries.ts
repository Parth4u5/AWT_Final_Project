/**
 * UI dictionaries for English + Hindi chrome strings (Phase 7, 7.6).
 * Scope is deliberately the app chrome — navbar, home, auth pages —
 * not long-form docs or lesson bodies, which stay English for now.
 * English is the fallback for any missing Hindi key.
 */
export const en = {
  "nav.lessons": "Lessons",
  "nav.howItWorks": "How It Works",
  "nav.contact": "Contact",
  "nav.challenges": "Challenges",
  "nav.leaderboard": "Leaderboard",
  "nav.login": "Login",
  "nav.register": "Register",
  "nav.dashboard": "Dashboard",
  "nav.admin": "Admin",
  "nav.logout": "Logout",
  "nav.themeLight": "Light",
  "nav.themeDark": "Dark",
  "nav.language": "Switch language",
  "home.heroBody":
    "Visualize JavaScript execution step by step. Understand variable state changes, inspect logs, and learn code flow faster.",
  "home.goWorkspace": "Go to Workspace",
  "home.adminPanel": "Admin Panel",
  "home.stats":
    "22 examples · 10 challenges · 5 free runs — no account needed to start.",
  "home.previewTitle": "Live preview — click a line to step through it",
  "home.tryPlayground": "Try it in the playground",
  "home.featureStepsTitle": "See every step, not just the output",
  "home.featureStepsBody":
    "Follow execution line by line with clear step snapshots — scope, call stack, and console output stay in sync at every step.",
  "home.learnTitle": "Learn by stepping",
  "home.learnBody":
    "Understand scope, assignments, and logs without guessing — set breakpoints and scrub the timeline freely.",
  "home.learnFoot":
    "Every control drives the same trace — step forward, jump back, or set a breakpoint and run straight to it.",
  "home.debugTitle": "Debug smarter",
  "home.debugBody":
    "Inspect variable states over time to catch logic bugs quickly.",
  "home.challengesTitle": "Practice with challenges",
  "home.browseChallenges": "Browse challenges",
  "home.tutorTitle": "Ask why, step by step",
  "home.tutorFoot": "Answers are grounded in your actual scope and call stack.",
  "home.ctaTitle": "Run your first program in seconds",
  "home.ctaBody":
    "Five free runs, no account needed. Create a free account when you want to save, share, and solve challenges.",
  "home.ctaRegister": "Create a free account",
  "home.ctaOpen": "Open the playground",
  "auth.loginTitle": "Welcome Back",
  "auth.loginSubtitle": "Login to continue using JS Flow",
  "auth.loggingIn": "Logging in...",
  "auth.noAccountPrefix": "Do not have an account?",
  "auth.registerTitle": "Create Account",
  "auth.registering": "Registering...",
  "auth.haveAccountPrefix": "Already have an account?",
} as const;

export type DictKey = keyof typeof en;
export type Lang = "en" | "hi";

export const hi: Record<DictKey, string> = {
  "nav.lessons": "पाठ",
  "nav.howItWorks": "यह कैसे काम करता है",
  "nav.contact": "संपर्क",
  "nav.challenges": "चुनौतियाँ",
  "nav.leaderboard": "लीडरबोर्ड",
  "nav.login": "लॉग इन",
  "nav.register": "रजिस्टर",
  "nav.dashboard": "डैशबोर्ड",
  "nav.admin": "एडमिन",
  "nav.logout": "लॉग आउट",
  "nav.themeLight": "हल्का",
  "nav.themeDark": "गहरा",
  "nav.language": "भाषा बदलें",
  "home.heroBody":
    "JavaScript के execution को एक-एक step करके देखें। Variable state के बदलाव समझें, logs देखें, और code flow को तेज़ी से सीखें।",
  "home.goWorkspace": "Workspace पर जाएँ",
  "home.adminPanel": "एडमिन पैनल",
  "home.stats":
    "22 उदाहरण · 10 चुनौतियाँ · 5 मुफ़्त runs — शुरू करने के लिए खाता नहीं चाहिए।",
  "home.previewTitle": "Live preview — step देखने के लिए किसी line पर क्लिक करें",
  "home.tryPlayground": "Playground में आज़माएँ",
  "home.featureStepsTitle": "सिर्फ़ output नहीं, हर step देखें",
  "home.featureStepsBody":
    "Scope, call stack और console output हर step पर sync रहते हुए execution को line by line follow करें।",
  "home.learnTitle": "Step करके सीखें",
  "home.learnBody":
    "बिना guess किए scope, assignments और logs समझें — breakpoints लगाएँ और timeline को freely scrub करें।",
  "home.learnFoot":
    "हर control एक ही trace चलाता है — आगे बढ़ें, पीछे जाएँ, या breakpoint लगाकर सीधे वहाँ run करें।",
  "home.debugTitle": "Smarter debug करें",
  "home.debugBody":
    "Logic bugs को जल्दी पकड़ने के लिए समय के साथ variable states देखें।",
  "home.challengesTitle": "Challenges से practice करें",
  "home.browseChallenges": "Challenges देखें",
  "home.tutorTitle": "पूछें क्यों, step by step",
  "home.tutorFoot": "जवाब आपके असली scope और call stack पर आधारित होते हैं।",
  "home.ctaTitle": "सेकंडों में अपना पहला program चलाएँ",
  "home.ctaBody":
    "पाँच मुफ़्त runs, खाता नहीं चाहिए। Save, share और challenges solve करने के लिए मुफ़्त खाता बनाएँ।",
  "home.ctaRegister": "मुफ़्त खाता बनाएँ",
  "home.ctaOpen": "Playground खोलें",
  "auth.loginTitle": "वापस स्वागत है",
  "auth.loginSubtitle": "JS Flow का उपयोग जारी रखने के लिए लॉग इन करें",
  "auth.loggingIn": "लॉग इन हो रहा है...",
  "auth.noAccountPrefix": "खाता नहीं है?",
  "auth.registerTitle": "खाता बनाएँ",
  "auth.registering": "रजिस्टर हो रहा है...",
  "auth.haveAccountPrefix": "पहले से खाता है?",
};

export const dictionaries: Record<Lang, Record<DictKey, string>> = { en, hi };
