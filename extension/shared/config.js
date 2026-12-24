// Everything the parts of the extension share lives on `Snag`. Loaded first everywhere.
globalThis.Snag = {
  // Installed from the Chrome Web Store: the live site. Loaded from this folder: the site on this computer.
  SITE: 'update_url' in chrome.runtime.getManifest() ? 'https://snagai.pro' : 'http://localhost:5500',
  /** What each feature costs. The server decides; this is only for the labels. */
  COSTS: { letter: 1, job: 1, feed: 1, profile: 10 },
  PACKS: [
    { id: 'credits_200', credits: 200, price: 9, for: 'For applying now and then' },
    { id: 'credits_500', credits: 500, price: 19, for: 'For applying every week' },
    { id: 'credits_1200', credits: 1200, price: 35, for: 'For applying every day', popular: true },
    { id: 'credits_2500', credits: 2500, price: 55, for: 'For agencies and teams' }
  ],
  /** Upwork's own categories and sub-categories, with the names and the order of its job search (December 2026). */
  CATEGORIES: {
    'Accounting & Consulting': ['Accounting & Bookkeeping', 'Financial Planning', 'Management Consulting & Analysis', 'Other - Accounting & Consulting', 'Personal & Professional Coaching', 'Recruiting & Human Resources'],
    'Admin Support': ['Data Entry & Transcription Services', 'Market Research & Product Reviews', 'Project Management', 'Virtual Assistance'],
    'Customer Service': ['Community Management & Tagging', 'Customer Service & Tech Support'],
    'Data Science & Analytics': ['AI & Machine Learning', 'Data Analysis & Testing', 'Data Extraction/ETL', 'Data Mining & Management'],
    'Design & Creative': ['Art & Illustration', 'Audio & Music Production', 'Branding & Logo Design', 'Graphic, Editorial & Presentation Design', 'NFT, AR/VR & Game Art', 'Performing Arts', 'Photography', 'Product Design', 'Video & Animation'],
    'Engineering & Architecture': ['3D Modeling & CAD', 'Building & Landscape Architecture', 'Chemical Engineering', 'Civil & Structural Engineering', 'Contract Manufacturing', 'Electrical & Electronic Engineering', 'Energy & Mechanical Engineering', 'Interior & Trade Show Design', 'Physical Sciences'],
    'IT & Networking': ['Database Management & Administration', 'DevOps & Solution Architecture', 'ERP/CRM Software', 'Information Security & Compliance', 'Network & System Administration'],
    'Legal': ['Corporate & Contract Law', 'Finance & Tax Law', 'International & Immigration Law', 'Public Law'],
    'Sales & Marketing': ['Digital Marketing', 'Lead Generation & Telemarketing', 'Marketing, PR & Brand Strategy'],
    'Translation': ['Language Tutoring & Interpretation', 'Translation & Localization Services'],
    'Web, Mobile & Software Dev': ['AI Apps & Integration', 'Blockchain, NFT & Cryptocurrency', 'Desktop Application Development', 'Ecommerce Development', 'Game Design & Development', 'Mobile Development', 'Other - Software Development', 'Product Management & Scrum', 'QA Testing', 'Scripts & Utilities', 'Web & Mobile Design', 'Web Development'],
    'Writing': ['Content Writing', 'Editing & Proofreading Services', 'Professional & Business Writing', 'Sales & Marketing Copywriting']
  },
  MOST_CATEGORIES: 10
};
