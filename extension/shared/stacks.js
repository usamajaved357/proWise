// Which skills belong together. Nobody lists every tool they know: someone who builds mobile
// apps covers Android, and someone who works with Next.js covers Vercel. So a skill a job asks
// for is compared by its stack, and only one from a different stack counts as missing.
{
  /** Name, and the words that belong to it. A skill can be in several. */
  const STACKS = {
    mobile: 'react native|expo|flutter|dart|swift|swiftui|uikit|objective c|kotlin|jetpack compose|xcode|testflight|app store|google play|ionic|cordova|capacitor|hybrid app|cross platform|(?:mobile|ios|android|iphone|ipad)(?! (?:app )?(?:ui |ux )?(?:design|marketing))',
    web: 'react(?:.js|js)?(?! native)|next(?:.js|js)|vue(?:.js|js)?|nuxt(?:.js|js)?|angular(?:.js|js)?|svelte(?:kit)?|remix|astro|typescript|javascript|es6|jquery|html5?|css3?|sass|scss|tailwind(?:css| css)?|bootstrap|material ui|shadcn(?: ui)?|redux|front ?end|full ?stack|web (?:app|apps|application|applications|development|developer|programming)|website development|responsive|single page application|progressive web app|pwa|vite|webpack|vercel|netlify|ui implementation',
    node: 'node(?:.js|js)?|express(?:.js|js)?|nest(?:.js|js)|next(?:.js|js)|fastify|hono|deno|bun|trpc|socket.io|typescript|javascript|full ?stack',
    python: 'python|django|flask|fastapi|celery', php: 'php|laravel|symfony|codeigniter|livewire', ruby: 'ruby|rails|ruby on rails', java: 'java|spring|spring boot|hibernate', dotnet: 'c#|.net|asp.net|.net core|blazor', go: 'golang|go', rust: 'rust', cpp: 'c\\+\\+|embedded|firmware|arduino|raspberry pi|microcontroller',
    server: 'back ?end|api|apis|rest|restful|graphql|oauth|oauth2|authentication|authorization|jwt|sso|websockets?|webhooks?|microservices?|server|stripe|paypal|payment gateway|payments?|integrations?|full ?stack',
    data: 'databases?|sql|mysql|postgres(?:ql)?|sqlite|mongodb|mariadb|redis|supabase|firebase|firestore|prisma|dynamodb|orm',
    cloud: 'aws|amazon web services|azure|google cloud|gcp|cloud|docker|kubernetes|terraform|ansible|jenkins|devops|ci cd|linux|sysadmin|site reliability',
    ai: 'ai|artificial intelligence|llms?|large language models?|gpt|openai|chatgpt|claude|anthropic|gemini|langchain|langgraph|rag|prompt engineering|chatbots?|generative|agentic|multi agent|vector database|model context protocol|mcp',
    ml: 'machine learning|deep learning|tensorflow|pytorch|computer vision|data science|natural language processing|nlp|neural networks?',
    automation: 'zapier|make.com|n8n|integromat|airtable|no code|low code|power automate|workflow automation|bubble.io|retool',
    wordpress: 'wordpress|elementor|woocommerce|divi|gutenberg', shopify: 'shopify|liquid', sitebuilder: 'webflow|wix|squarespace|framer',
    design: 'figma|adobe xd|sketch|wireframing|prototyping|(?:ui|ux|ui ux|web|website|app|product|interface|user interface|interaction)(?: ui| ux)? design|user experience',
    graphic: 'graphic design|logo|illustrator|photoshop|branding|brand identity|print design|illustration|canva',
    game: 'unity|unreal|godot|game', web3: 'blockchain|solidity|web3|smart contracts?|ethereum|nft|solana', render: 'metal|opengl|vulkan|shaders?|3d',
    analysis: 'excel|tableau|power bi|data analysis|data visualization|data entry|spreadsheets?', marketing: 'seo|sem|ppc|google ads|facebook ads|amazon (?:ads|ppc|fba)|social media|marketing|lead generation|copywriting|content writing',
    video: 'video editing|premiere pro|after effects|animation|motion graphics', language: 'translation|translator|transcription|proofreading|voice over'
  };
  const FIND = Object.entries(STACKS).map(([name, words]) => [name, new RegExp(` (?:${words.replace(/(?<!\\)\.(?=js|io|com|net)/g, '\\.')})(?= )`)]);
  /** Known by anyone who builds software. */
  const EVERYDAY = / (?:git|github|gitlab|agile|scrum|jira|debugging|testing|unit testing|software (?:development|engineering|architecture|testing)|programming|coding|computer science|saas(?: development)?|mvp(?: development)?|english|communication|problem solving|project management|documentation|code review|deployment|maintenance|bug fixes?)(?= )/;
  const BUILDS = ['mobile', 'web', 'node', 'python', 'php', 'ruby', 'java', 'dotnet', 'go', 'rust'];
  /** What comes with building software of any kind: talking to a server, keeping data. */
  const COMES_WITH = { server: BUILDS, data: [...BUILDS.filter((x) => x !== 'mobile'), 'server'] };
  const plain = (s) => ` ${String(s).toLowerCase().replace(/[-_/,|()&:]/g, ' ').replace(/[^a-z0-9+#.\s]/g, ' ').replace(/\.(?=\s|$)/g, ' ').replace(/\s+/g, ' ').trim()} `;
  const of = (words) => { const s = plain(words); return FIND.filter(([, find]) => find.test(s)).map(([name]) => name); };

  /** The stacks somebody works in, from everything their profile says they do. */
  Snag.stacks = (words) => new Set(words.flatMap(of));
  /** "same" when it belongs to a stack they work in, "other" when it is from a different one, null when we don't know the word. */
  Snag.stackOf = (skill, mine, job = []) => {
    const builds = BUILDS.some((x) => mine.has(x)), all = of(skill);
    if (!all.length) return EVERYDAY.test(plain(skill)) && builds ? 'same' : null;
    // "Shopify API" is about Shopify, not about APIs.
    const named = all.filter((x) => !COMES_WITH[x]), told = named.length ? named : all;
    // An app or a site often lists some design too. That is fine beside their own work, but a design job stays a design job.
    if (told.includes('design') && ['mobile', 'web'].some((x) => mine.has(x)) && job.flatMap(of).some((x) => BUILDS.includes(x) && mine.has(x))) return 'same';
    return told.some((x) => mine.has(x) || COMES_WITH[x]?.some((y) => mine.has(y))) ? 'same' : 'other';
  };
}
