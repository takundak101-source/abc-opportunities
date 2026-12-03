export const SITE_CONFIG = {
  name: "ABC Opportunities",
  shortName: "ABC Opportunities",
  domain: "abcopportunities.com",
  url: "https://abcopportunities.com",
  email: "info@abcopportunities.com",
  description:
    "Discover verified global remote jobs, Zimbabwe vacancies, fully funded scholarships, fellowships, internships, and practical career advice.",
  adsenseClient:
    process.env.NEXT_PUBLIC_ADSENSE_CLIENT || "ca-pub-1270317704243280",
  ezoicVerification: "09uTlN7Hvasi29o4eDOoqi0CaYMuZM",
  allowedAdminEmail: process.env.NEXT_PUBLIC_ADMIN_EMAIL || "",
};

export interface NavSubItem {
  label: string;
  href: string;
}

export interface NavItem {
  label: string;
  href: string;
  children?: NavSubItem[];
}

export const NAV_ITEMS: NavItem[] = [
  { label: "Home", href: "/" },
  {
    label: "Remote",
    href: "/category/remote",
    children: [
      { label: "Global", href: "/category/remote?tag=global" },
      { label: "United States", href: "/category/remote?tag=us" },
      { label: "Africa", href: "/category/remote?tag=africa" },
      { label: "Canada", href: "/category/remote?tag=canada" },
      { label: "Europe", href: "/category/remote?tag=europe" },
      { label: "LATAM", href: "/category/remote?tag=latam" },
      { label: "Asia", href: "/category/remote?tag=asia" },
      { label: "Oceania", href: "/category/remote?tag=oceania" },
      { label: "Middle East", href: "/category/remote?tag=middle-east" },
    ],
  },
  {
    label: "Zimbabwe",
    href: "/category/zimbabwe",
    children: [
      { label: "Harare", href: "/category/zimbabwe?tag=harare" },
      { label: "Bulawayo", href: "/category/zimbabwe?tag=bulawayo" },
      { label: "Midlands", href: "/category/zimbabwe?tag=midlands" },
      { label: "Masvingo", href: "/category/zimbabwe?tag=masvingo" },
      { label: "Mash East", href: "/category/zimbabwe?tag=masheast" },
      { label: "Manicaland", href: "/category/zimbabwe?tag=manicaland" },
      { label: "Mash Central", href: "/category/zimbabwe?tag=mashcentral" },
      { label: "Mat North", href: "/category/zimbabwe?tag=matnorth" },
      { label: "Mat South", href: "/category/zimbabwe?tag=matsouth" },
      { label: "Mash West", href: "/category/zimbabwe?tag=mashwest" },
    ],
  },
  {
    label: "Fellowships",
    href: "/category/fellowships",
    children: [
      { label: "Global", href: "/category/fellowships?tag=global" },
      { label: "Africa", href: "/category/fellowships?tag=africa" },
      { label: "United States", href: "/category/fellowships?tag=us" },
      { label: "Canada", href: "/category/fellowships?tag=canada" },
      { label: "Europe", href: "/category/fellowships?tag=europe" },
      { label: "Asia", href: "/category/fellowships?tag=asia" },
      { label: "Oceania", href: "/category/fellowships?tag=oceania" },
      { label: "Middle East", href: "/category/fellowships?tag=middle-east" },
    ],
  },
  {
    label: "CareerHack",
    href: "/category/careerhack",
    children: [
      { label: "Skills", href: "/category/careerhack?tag=skills" },
      { label: "CVs and Cover Letters", href: "/category/careerhack?tag=cvs" },
      { label: "JobSearch", href: "/category/careerhack?tag=jobsearch" },
      { label: "Interviews", href: "/category/careerhack?tag=interviews" },
      { label: "Growth", href: "/category/careerhack?tag=growth" },
    ],
  },
  { label: "Post a Job", href: "/contact#post-a-job" },
];

export const CATEGORIES = [
  {
    slug: "remote",
    name: "Global",
    description:
      "International remote jobs, paid internships, and global consultancies open worldwide.",
  },
  {
    slug: "fellowships",
    name: "Fellowships",
    description:
      "Fully funded research fellowships, leadership programs, and academic grants.",
  },
  {
    slug: "zimbabwe",
    name: "Zimbabwe",
    description:
      "Verified job vacancies, graduate trainee programs, and NGO openings across Zimbabwe.",
  },
  {
    slug: "careerhack",
    name: "CareerHack",
    description:
      "Scholarships, essay competitions, CV tips, and career growth guides.",
  },
  {
    slug: "consultancies",
    name: "Consultancies",
    description: "Short-term and specialist consultancy contracts.",
  },
  {
    slug: "internships",
    name: "Internships",
    description: "Paid internships, industrial attachments, and graduate placements.",
  },
] as const;
