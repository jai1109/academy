import type {
  BatchSlot,
  BoardOption,
  LearningMode,
  SoftwareCourse,
  TuitionBand,
} from '../types/academy';

export const ACADEMY_IMAGES = {
  logo: '/src/assets/images/skill_blog_logo_1796550595687.jpg',
  ambientBg: '/src/assets/images/academy_pro_backdrop_1796541758299.jpg',
  studentDashboardBg: '/src/assets/images/student_dashboard_backdrop_1796585128722.jpg',
  studentPortalBg: '/src/assets/images/student_portal_backdrop_1796585005253.jpg',
  hero: '/src/assets/images/hero_coding_academy_1796483104959.jpg',
  softwareTrack: '/src/assets/images/track_software_code_1796483106582.jpg',
  schoolTuition: '/src/assets/images/track_school_tuition_1796483106805.jpg',
  loginVisual: '/src/assets/images/login_portal_visual_1796483106974.jpg',
} as const;

// Strictly mirrored with firebase-blueprint.json & firestore.rules
export const PHONE_REGEX = /^[0-9+\-\s()]{7,24}$/;
export const OPTIONAL_PHONE_REGEX = /^$|^[0-9+\-\s()]{7,24}$/;
export const ID_REGEX = /^[a-zA-Z0-9_-]+$/;
export const ADMIN_EMAIL_REGEX = /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/;

export const BATCH_SLOTS: BatchSlot[] = [
  'Morning (7:00–9:00 AM)',
  'After-School (3:30–5:30 PM)',
  'Evening (6:00–8:00 PM)',
  'Weekend (Sat–Sun)',
];

export const LEARNING_MODES: LearningMode[] = [
  'Live Online',
  'In-Center Classroom',
  'Hybrid',
];

export const SCHOOL_BOARDS: Exclude<BoardOption, 'Not Applicable'>[] = [
  'CBSE',
  'ICSE',
  'State Board',
];

export const ALLOWED_TUITION_SUBJECTS = [
  'Mathematics',
  'Science',
  'English',
  'Social Studies',
  'Computer Basics',
  'Olympiad Prep',
  'Career Guidance',
  'Soft Skills Development',
] as const;

export const ALLOWED_SOFTWARE_MODULES = [
  'Core Programming Track',
  'Projects & Code Review',
  'DSA & Problem Solving',
  'Resume Preparations',
  'Mock Interviews',
  'Manual & Automation Testing',
  'Playwright TypeScript',
] as const;

export const BOOTSTRAPPED_ADMIN_EMAIL = 'jaibroreddy@gmail.com';

export const HERO_METRICS = [
  { value: '1,420+', label: 'Active Students', context: '2025–26 academic cycle' },
  { value: '18', label: 'Live Cohorts', context: 'Weekday & weekend batches' },
  { value: '96.4%', label: 'Board Distinction', context: 'Class 10 students above 85%' },
  { value: '1 : 12', label: 'Mentor Ratio', context: 'Capped interactive groups' },
] as const;

export const SOFTWARE_COURSES: SoftwareCourse[] = [
  {
    id: 'python-automation',
    title: 'Python & Automation',
    shortCode: 'PY',
    level: 'Beginner',
    durationWeeks: 12,
    hoursPerWeek: 6,
    monthlyFee: 2499,
    accent: 'cyan',
    summary:
      'Build clean problem-solving habits from day one with Python syntax, file workflows, APIs, and data analysis scripts.',
    outcome: 'Ship 4 real CLI & web-scraping utilities plus a mini data dashboard.',
    syllabus: [
      'Variables, control flow, functions & modular design',
      'Lists, dictionaries, file I/O, JSON & error handling',
      'Object-oriented Python & third-party packages',
      'REST API requests, automation scripts & capstone',
    ],
    recommendedModules: ['Core Programming Track', 'Projects & Code Review'],
  },
  {
    id: 'javascript-react',
    title: 'JavaScript & React Web Dev',
    shortCode: 'JS',
    level: 'Career Track',
    durationWeeks: 16,
    hoursPerWeek: 8,
    monthlyFee: 3499,
    accent: 'indigo',
    summary:
      'Master modern HTML, CSS, TypeScript-ready JavaScript, and component-driven React applications with live deployment.',
    outcome: 'Deploy 3 responsive portfolio web apps with real authentication and APIs.',
    syllabus: [
      'Semantic HTML5, responsive Tailwind CSS layouts',
      'ES2024 JavaScript, async/await & DOM architecture',
      'React hooks, state management & routing patterns',
      'Full-stack API integration & production deployment',
    ],
    recommendedModules: ['Core Programming Track', 'Projects & Code Review'],
  },
  {
    id: 'java-spring',
    title: 'Java & Backend Fundamentals',
    shortCode: 'JV',
    level: 'Intermediate',
    durationWeeks: 14,
    hoursPerWeek: 6,
    monthlyFee: 2999,
    accent: 'amber',
    summary:
      'Structured object-oriented programming in Java covering collections, multithreading, JDBC, and Spring Boot REST APIs.',
    outcome: 'Design and test a complete database-backed REST backend service.',
    syllabus: [
      'Core Java, OOP pillars, interfaces & generics',
      'Collections framework, streams & exception hierarchies',
      'Database connectivity, SQL integration & unit tests',
      'Spring Boot controllers, validation & auth basics',
    ],
    recommendedModules: ['Core Programming Track', 'Projects & Code Review'],
  },
  {
    id: 'cpp-problem-solving',
    title: 'C & C++ Problem Solving',
    shortCode: 'C++',
    level: 'Beginner',
    durationWeeks: 12,
    hoursPerWeek: 6,
    monthlyFee: 2299,
    accent: 'emerald',
    summary:
      'Understand how computers work under the hood—pointers, memory models, STL containers, and competitive coding logic.',
    outcome: 'Solve 120+ graded algorithmic problems across loops, recursion, and STL.',
    syllabus: [
      'C foundations, pointers, arrays & memory layout',
      'C++ classes, templates & reference semantics',
      'Standard Template Library: vectors, maps & sets',
      'Recursion, sorting & timed problem sets',
    ],
    recommendedModules: ['Core Programming Track', 'DSA & Problem Solving'],
  },
  {
    id: 'sql-databases',
    title: 'SQL & Database Engineering',
    shortCode: 'SQL',
    level: 'Intermediate',
    durationWeeks: 8,
    hoursPerWeek: 5,
    monthlyFee: 1999,
    accent: 'cyan',
    summary:
      'Write fast, accurate queries and model normalized relational schemas with joins, indexing, window functions, and views.',
    outcome: 'Architect an e-commerce & school database schema with benchmarked queries.',
    syllabus: [
      'Relational modeling, primary/foreign keys & 3NF',
      'Complex joins, CTEs, subqueries & aggregations',
      'Window functions & reporting query design',
      'Indexes, query plans & transaction safety',
    ],
    recommendedModules: ['Core Programming Track', 'Projects & Code Review'],
  },
  {
    id: 'dsa-interview-prep',
    title: 'DSA & Technical Interview Prep',
    shortCode: 'DSA',
    level: 'Career Track',
    durationWeeks: 14,
    hoursPerWeek: 8,
    monthlyFee: 3299,
    accent: 'indigo',
    summary:
      'Structured mastery of arrays, trees, graphs, dynamic programming, and time-space complexity with weekly mock reviews.',
    outcome: 'Complete 200+ curated interview problems with 1-on-1 code feedback.',
    syllabus: [
      'Sliding window, two pointers, stacks & linked lists',
      'Binary trees, BSTs, heaps & recursion patterns',
      'Graph traversals, shortest paths & union-find',
      'Dynamic programming & timed mock interviews',
    ],
    recommendedModules: ['Core Programming Track', 'DSA & Problem Solving'],
  },
  {
    id: 'manual-automation-testing',
    title: 'Manual & Automation Testing',
    shortCode: 'QA',
    level: 'Beginner',
    durationWeeks: 12,
    hoursPerWeek: 6,
    monthlyFee: 2799,
    accent: 'cyan',
    summary:
      'Complete QA engineering track covering test planning, bug lifecycle, API testing with Postman, and end-to-end UI test automation frameworks.',
    outcome: 'Author real test suites, bug reports, API collections, and an automated regression framework.',
    syllabus: [
      'SDLC, STLC, test case design & equivalence partitioning',
      'Defect lifecycle, Jira workflows & Agile sprint testing',
      'REST API testing with Postman, assertions & collections',
      'UI test automation fundamentals, Page Object Model & CI runs',
    ],
    recommendedModules: ['Manual & Automation Testing', 'Projects & Code Review'],
  },
  {
    id: 'playwright-typescript',
    title: 'Playwright with TypeScript',
    shortCode: 'PW',
    level: 'Intermediate',
    durationWeeks: 8,
    hoursPerWeek: 6,
    monthlyFee: 2999,
    accent: 'indigo',
    summary:
      'Build fast, reliable cross-browser end-to-end and API test suites using modern Microsoft Playwright with strongly typed TypeScript.',
    outcome: 'Ship a CI-ready Playwright TypeScript framework with trace viewer, fixtures, and HTML reports.',
    syllabus: [
      'TypeScript essentials, async/await & strict typing for QA',
      'Playwright locators, auto-waiting, assertions & browser contexts',
      'Page Object Model, custom fixtures, API testing & network mocking',
      'Parallel sharding, Trace Viewer debugging & GitHub Actions CI',
    ],
    recommendedModules: ['Playwright TypeScript', 'Projects & Code Review'],
  },
  {
    id: 'resume-preparations',
    title: 'Resume Preparations',
    shortCode: 'RES',
    level: 'Career Track',
    durationWeeks: 3,
    hoursPerWeek: 4,
    monthlyFee: 1499,
    accent: 'emerald',
    summary:
      'Hands-on resume crafting for tech and fresher roles covering ATS-friendly formatting, measurable project impact bullets, and GitHub/LinkedIn alignment.',
    outcome: 'Walk away with a recruiter-ready, ATS-optimized resume and polished LinkedIn & GitHub profiles.',
    syllabus: [
      'ATS-friendly layout, structure & keyword targeting',
      'Writing strong action-oriented project & internship bullets',
      'GitHub README, portfolio & LinkedIn profile alignment',
      'Tailoring resumes for internships, fresher & developer roles',
    ],
    recommendedModules: ['Resume Preparations', 'Projects & Code Review'],
  },
  {
    id: 'mock-interviews',
    title: 'Mock Interviews',
    shortCode: 'MOCK',
    level: 'Career Track',
    durationWeeks: 4,
    hoursPerWeek: 4,
    monthlyFee: 1999,
    accent: 'amber',
    summary:
      'Realistic timed 1-on-1 interview simulations with practicing industry engineers, followed by structured scorecard feedback and action plans.',
    outcome: 'Complete 8+ graded technical, system-thinking, and HR mock rounds with personalized improvement notes.',
    syllabus: [
      'Timed live coding & problem-solving simulations',
      'Project deep-dive & architecture defense rounds',
      'HR, culture-fit & managerial panel mock sessions',
      'Detailed scorecard review & weak-area coaching',
    ],
    recommendedModules: ['Mock Interviews', 'Resume Preparations'],
  },
];

export const TUITION_BANDS: TuitionBand[] = [
  {
    id: 'primary',
    label: 'Primary (1–5)',
    rangeLabel: 'Classes 1 to 5',
    grades: ['Class 1', 'Class 2', 'Class 3', 'Class 4', 'Class 5'],
    baseMonthlyFee: 1499,
    perExtraSubjectFee: 350,
    batchSize: 8,
    summary:
      'Concept-first foundational coaching that builds reading fluency, mental arithmetic confidence, and daily homework discipline.',
    focusPoints: [
      'Visual number sense, phonics & structured reading practice',
      'Guided homework review before students leave each session',
      'Monthly parent progress calls with clear worksheet portfolios',
    ],
    availableSubjects: [
      'Mathematics',
      'English',
      'Science',
      'Social Studies',
      'Computer Basics',
      'Career Guidance',
      'Soft Skills Development',
    ],
  },
  {
    id: 'middle',
    label: 'Middle (6–8)',
    rangeLabel: 'Classes 6 to 8',
    grades: ['Class 6', 'Class 7', 'Class 8'],
    baseMonthlyFee: 1899,
    perExtraSubjectFee: 400,
    batchSize: 10,
    summary:
      'Bridge the jump from arithmetic to algebra, geometry, and structured lab sciences while introducing logical coding basics.',
    focusPoints: [
      'NCERT & ICSE chapter mastery with weekly micro-quizzes',
      'Dedicated doubt-clearing desks every Friday evening',
      'Optional Olympiad & scratch/Python logic enrichment',
    ],
    availableSubjects: [
      'Mathematics',
      'Science',
      'English',
      'Social Studies',
      'Computer Basics',
      'Olympiad Prep',
      'Career Guidance',
      'Soft Skills Development',
    ],
  },
  {
    id: 'high',
    label: 'High School (9–10)',
    rangeLabel: 'Classes 9 to 10',
    grades: ['Class 9', 'Class 10'],
    baseMonthlyFee: 2399,
    perExtraSubjectFee: 450,
    batchSize: 12,
    summary:
      'Intensive board-exam preparation with chapter-by-chapter derivations, timed sample papers, and individual error-log reviews.',
    focusPoints: [
      'Full syllabus completion by December with 12 mock board exams',
      'Line-by-line marking scheme evaluation for step marks',
      'Targeted Physics, Chemistry, Biology & Maths numerical drills',
    ],
    availableSubjects: [
      'Mathematics',
      'Science',
      'English',
      'Social Studies',
      'Computer Basics',
      'Olympiad Prep',
      'Career Guidance',
      'Soft Skills Development',
    ],
  },
];

export const COACHING_GUIDANCE_PROGRAMS = [
  {
    id: 'career-guidance',
    title: 'Career Guidance',
    subject: 'Career Guidance',
    tag: '1-on-1 & Parent Sessions',
    summary:
      'Structured mentoring to help students explore strengths, select the right stream after Class 10, and map long-term academic and career pathways.',
    highlights: [
      'Aptitude, interest & subject-strength discovery',
      'Stream selection roadmap (Science, Commerce, Arts & Tech)',
      'Competitive exam planning & goal-setting with parents',
    ],
  },
  {
    id: 'soft-skills-development',
    title: 'Soft Skills Development',
    subject: 'Soft Skills Development',
    tag: 'Communication & Personality',
    summary:
      'Practical coaching to build confident spoken communication, presentation skills, teamwork, leadership mindset, and disciplined study habits.',
    highlights: [
      'Spoken English, public speaking & stage confidence',
      'Active listening, teamwork & leadership activities',
      'Time management, goal-setting & positive attitude',
    ],
  },
] as const;

export const MENTORS = [
  {
    name: 'Raghavendra Nair',
    role: 'Lead Software Instructor · Python & Backend',
    experience: '11 years industry engineering',
    bio: 'Former senior platform engineer specializing in beginner-friendly systems thinking, Java, and Python automation projects.',
    initials: 'RN',
    accent: 'cyan' as const,
  },
  {
    name: 'Ananya Deshmukh',
    role: 'Head of Mathematics · Classes 6–10',
    experience: '9 years CBSE & ICSE coaching',
    bio: 'Known for visual geometry proofs and calm, step-by-step board exam strategies that raise student confidence within one term.',
    initials: 'AD',
    accent: 'emerald' as const,
  },
  {
    name: 'Karthik Subramanian',
    role: 'Frontend & DSA Mentor · React & C++',
    experience: '8 years full-stack & mentoring',
    bio: 'Guides high-school and college learners through React web architecture, Git workflows, and structured algorithmic interviews.',
    initials: 'KS',
    accent: 'indigo' as const,
  },
] as const;

export const TESTIMONIALS = [
  {
    quote:
      'Before joining Skill Blog Academy, my daughter struggled with Class 9 geometry and scored 68% in midterms. After one term of small-group Maths and Science tuitions, she finished Class 10 boards with 94% aggregate.',
    name: 'Meenakshi Reddy',
    role: 'Parent of Class 10 CBSE Student',
    metric: '+26% exam score gain in 2 terms',
  },
  {
    quote:
      'I joined the JavaScript & React cohort with zero coding experience outside school HTML. Weekly code reviews helped me ship three live projects and land my first junior developer internship.',
    name: 'Siddharth Verma',
    role: 'B.Tech Final Year · Web Dev Cohort',
    metric: '3 deployed apps in 16 weeks',
  },
] as const;

export function calculateTuitionFee(band: TuitionBand, subjectCount: number): number {
  const safeCount = Math.max(1, Math.min(6, subjectCount));
  if (safeCount <= 2) {
    return band.baseMonthlyFee;
  }
  return band.baseMonthlyFee + (safeCount - 2) * band.perExtraSubjectFee;
}

export function formatFee(amount: number): string {
  return `₹${amount.toLocaleString('en-IN')}`;
}
