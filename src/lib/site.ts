export const site = {
  name: "Huy Tran",
  // The title has to be the words a recruiter searches for, not a label you award
  // yourself. "Product engineer" matched no requisition anyone can apply to.
  role: "Full-stack and AI engineer",
  // The schema.org jobTitle that search engines and AI answer engines read. Kept
  // to the exact requisition title rather than the friendlier hero wording.
  jobTitle: "AI Engineer",
  location: "Almere",
  intro:
    "A chat room that only opens while you are actually at the train station it belongs to, a multi tenant SaaS for salons, and an offline first family app, all three on the App Store and Google Play. At Studio WIP, an agentic retrieval system that cites its sources or refuses to answer. Four games of my own are on Google Play, and I made a music player for iPhone.",
  /**
   * Reads above the role list, not in the hero. Two roles that overlap since July
   * are the first thing a reader notices in the dates, and a reader who is not told
   * why fills the gap with the worst version. It also says how the two roles are
   * connected, which the dates cannot.
   */
  situation:
    "In The Zone ran low on runway in June, three months in, so since July I work there part time. Studio WIP's founder had seen the agentic dashboard I built there and brought me in to take that idea further, which is the retrieval work above. I am not in a hurry to leave either, and I am open to the right thing.",
  availability:
    "Open to full-stack and AI engineering roles in Amsterdam, or remote in the EU. Dutch work authorisation, no sponsorship needed.",
  // A @tranmani.com address would read better here, but only if the mailbox exists.
  email: "minhhuy8137@gmail.com",
  phone: "+31 6 51446211",
  cta: {
    cv: "/cv",
    github: "https://github.com/tranmani",
    linkedin: "https://www.linkedin.com/in/minh-huy-tran/",
  },
  description:
    "Huy Tran, full-stack and AI engineer near Amsterdam. Built Perron, Lorenly and FamMedley, on the App Store and Google Play, and agentic retrieval at Studio WIP.",
} as const;
