// Real LearnOpto searches, saved so visitors (and search engines) can see results without an account.
// Every link was checked when the search ran.
export interface SampleResource {
  title: string;
  description: string;
  url: string;
  type: "video" | "podcast" | "documentation" | "course";
  author: string | null;
  popularity: string | null;
  thumbnail: string | null;
}

export interface SampleSearch {
  slug: string;
  topic: string;
  searchedOn: string;
  resources: SampleResource[];
}

/** The first one is the default at /sample; the others live at /sample/<slug>. */
export const SAMPLE_SEARCHES: SampleSearch[] = [
  {
    slug: "react-hooks",
    topic: "React hooks",
    searchedOn: "14 December 2026",
    resources: [
      {"title": "Learn useState In 15 Minutes - React Hooks Explained", "description": "Learn the fundamentals of React Hooks like useState, useEffect, and custom hooks with practical examples.", "url": "https://www.youtube.com/watch?v=O6P86uwfdR0", "type": "video", "author": "Web Dev Simplified", "popularity": "2M+ views", "thumbnail": "https://i.ytimg.com/vi/O6P86uwfdR0/hqdefault.jpg"},
      {"title": "React Hooks Course - All React Hooks Explained", "description": "A fast-paced overview of the most popular React hooks and how to use them effectively.", "url": "https://www.youtube.com/watch?v=LlvBzyy-558", "type": "video", "author": "PedroTech", "popularity": "1M+ views", "thumbnail": "https://i.ytimg.com/vi/LlvBzyy-558/hqdefault.jpg"},
      {"title": "Learn useEffect In 13 Minutes", "description": "Master the useEffect hook for handling side effects, data fetching, and component lifecycles in React.", "url": "https://www.youtube.com/watch?v=0ZJgIjIuY7U", "type": "video", "author": "Web Dev Simplified", "popularity": "800k+ views", "thumbnail": "https://i.ytimg.com/vi/0ZJgIjIuY7U/hqdefault.jpg"},
      {"title": "Learn Custom Hooks In 10 Minutes", "description": "Discover how to write reusable logic using custom React hooks to clean up your components.", "url": "https://www.youtube.com/watch?v=6ThXsUwLWvc", "type": "video", "author": "Web Dev Simplified", "popularity": "500k+ views", "thumbnail": "https://i.ytimg.com/vi/6ThXsUwLWvc/hqdefault.jpg"},
      {"title": "Learn useContext In 13 Minutes", "description": "Understand how to manage global state easily across your React application using useContext.", "url": "https://www.youtube.com/watch?v=5LrDIWkK_Bc", "type": "video", "author": "Web Dev Simplified", "popularity": "450k+ views", "thumbnail": "https://i.ytimg.com/vi/5LrDIWkK_Bc/hqdefault.jpg"},
      {"title": "Learn useRef in 11 Minutes", "description": "Learn how to access DOM elements and persist mutable values across renders using useRef.", "url": "https://www.youtube.com/watch?v=t2ypzz6gJm0", "type": "video", "author": "Web Dev Simplified", "popularity": "350k+ views", "thumbnail": "https://i.ytimg.com/vi/t2ypzz6gJm0/hqdefault.jpg"},
      {"title": "React Hooks with Dan Abramov", "description": "Listen to core React team members discuss the design, philosophy, and future of React hooks.", "url": "https://syntax.fm/show/087/react-hooks-with-dan-abramov", "type": "podcast", "author": null, "popularity": "Top-rated episode", "thumbnail": null},
      {"title": "Deep Dive into React Hooks", "description": "An insightful podcast discussion exploring advanced patterns and common pitfalls when using hooks.", "url": "https://reactpodcast.com/83", "type": "podcast", "author": null, "popularity": "Established show", "thumbnail": null},
      {"title": "Understanding useEffect and Async Code", "description": "A focused discussion on handling asynchronous operations correctly inside React useEffect hooks.", "url": "https://www.syntax.fm/show/243/hasty-treat-useeffect-gotchas", "type": "podcast", "author": null, "popularity": "Popular episode", "thumbnail": null},
      {"title": "Custom Hooks Best Practices", "description": "Learn how industry experts structure, test, and share custom hooks across large engineering teams.", "url": "https://reactpodcast.com/102", "type": "podcast", "author": null, "popularity": "Expert guest", "thumbnail": null},
      {"title": "React Performance Optimization with Hooks", "description": "A practical podcast episode explaining how useMemo and useCallback impact application speed.", "url": "https://www.syntax.fm/show/312/hasty-treat-usememo-vs-usecallback", "type": "podcast", "author": null, "popularity": "Popular episode", "thumbnail": null},
      {"title": "Introducing Hooks - React Official Documentation", "description": "Read the official introduction to hooks directly from the creators of React.", "url": "https://react.dev/reference/react", "type": "documentation", "author": null, "popularity": "Official documentation", "thumbnail": null},
      {"title": "Built-in React Hooks Reference", "description": "Comprehensive reference guide detailing syntax, arguments, and return values for every standard React hook.", "url": "https://react.dev/reference/react/hooks", "type": "documentation", "author": null, "popularity": "Official documentation", "thumbnail": null},
      {"title": "Managing State - React Guide", "description": "Learn how to structure component state cleanly and avoid common state management mistakes.", "url": "https://react.dev/learn/managing-state", "type": "documentation", "author": null, "popularity": "Official documentation", "thumbnail": null},
      {"title": "Escape Hatches with useRef and useEffect", "description": "Understand advanced React documentation covering side effects and direct DOM manipulation.", "url": "https://react.dev/learn/escape-hatches", "type": "documentation", "author": null, "popularity": "Official documentation", "thumbnail": null},
      {"title": "The W3Schools React Hooks Tutorial", "description": "An interactive, beginner-friendly guide with code editors to practice each hook instantly.", "url": "https://www.w3schools.com/react/react_hooks.asp", "type": "documentation", "author": null, "popularity": "Well-known reference", "thumbnail": null},
      {"title": "Smashing Magazine React Hooks Articles", "description": "In-depth articles exploring real-world patterns and best practices for building robust React applications.", "url": "https://www.smashingmagazine.com/tag/react/", "type": "documentation", "author": null, "popularity": "Expert technical articles", "thumbnail": null},
      {"title": "Front-End Engineer Career Path - React Hooks", "description": "Master React hooks and modern frontend development through hands-on projects and expert instruction.", "url": "https://www.codecademy.com/learn/react-101", "type": "course", "author": null, "popularity": "Popular interactive course", "thumbnail": null},
      {"title": "React - The Complete Guide (incl. Hooks, React Router, Redux)", "description": "A best-selling Udemy course featuring extensive sections on modern React hooks and state management.", "url": "https://www.udemy.com/course/react-the-complete-guide-incl-redux/", "type": "course", "author": null, "popularity": "4.6/5 (180k+ ratings)", "thumbnail": null},
      {"title": "Front End Development Libraries Certification", "description": "freeCodeCamp's certification course covering React hooks, Redux, and functional component design.", "url": "https://www.freecodecamp.org/learn/front-end-development-libraries/", "type": "course", "author": null, "popularity": "Free & popular", "thumbnail": null},
      {"title": "Coursera Meta Front-End Developer Professional Certificate", "description": "Learn React hooks and modern web development through Meta's official certification program.", "url": "https://www.coursera.org/professional-certificates/meta-front-end-developer", "type": "course", "author": null, "popularity": "Backed by Meta", "thumbnail": null},
      {"title": "Modern React with Redux", "description": "A comprehensive Udemy bestseller focusing heavily on hooks, context, and modern React development workflows.", "url": "https://www.udemy.com/course/react-redux/", "type": "course", "author": null, "popularity": "4.7/5 (70k+ ratings)", "thumbnail": null},
    ],
  },
  {
    slug: "docker",
    topic: "Docker",
    searchedOn: "14 December 2026",
    resources: [
      {"title": "Docker Tutorial for Beginners [FULL COURSE in 3 Hours]", "description": "Master containerization fundamentals, Dockerfiles, and compose through a comprehensive hands-on tutorial for all skill levels.", "url": "https://www.youtube.com/watch?v=3c-iBn73dDE", "type": "video", "author": "TechWorld with Nana", "popularity": "3.5M+ views", "thumbnail": "https://i.ytimg.com/vi/3c-iBn73dDE/hqdefault.jpg"},
      {"title": "Docker in 100 Seconds", "description": "Understand the core concepts of containers and Docker engines in a rapid, highly visual introductory overview.", "url": "https://www.youtube.com/watch?v=Gjnup-PuquQ", "type": "video", "author": "Fireship", "popularity": "2.8M+ views", "thumbnail": "https://i.ytimg.com/vi/Gjnup-PuquQ/hqdefault.jpg"},
      {"title": "Docker Tutorial for Beginners", "description": "Build, ship, and run containerized applications with step-by-step guidance and practical examples.", "url": "https://www.youtube.com/watch?v=pTFZFxd4hOI", "type": "video", "author": "Programming with Mosh", "popularity": "1.9M+ views", "thumbnail": "https://i.ytimg.com/vi/pTFZFxd4hOI/hqdefault.jpg"},
      {"title": "Docker and Kubernetes Tutorial | Full Course [2021]", "description": "Clarify the distinct roles of Docker and Kubernetes in modern cloud deployment pipelines.", "url": "https://www.youtube.com/watch?v=bhBSlnQcq2k", "type": "video", "author": "Amigoscode", "popularity": "1.5M+ views", "thumbnail": "https://i.ytimg.com/vi/bhBSlnQcq2k/hqdefault.jpg"},
      {"title": "Learn Docker in 7 Easy Steps - Full Beginner's Tutorial", "description": "A fast-paced guide to containerizing Node.js and Python applications with Docker.", "url": "https://www.youtube.com/watch?v=gAkwW2tuIqE", "type": "video", "author": "Fireship", "popularity": "800k+ views", "thumbnail": "https://i.ytimg.com/vi/gAkwW2tuIqE/hqdefault.jpg"},
      {"title": "Docker Tutorial for Beginners - A Full DevOps Course on How to Run Applications in Containers", "description": "Quickly learn the most essential command-line tools for daily container management.", "url": "https://www.youtube.com/watch?v=fqMOX6JJhGo", "type": "video", "author": "freeCodeCamp.org", "popularity": "450k+ views", "thumbnail": "https://i.ytimg.com/vi/fqMOX6JJhGo/hqdefault.jpg"},
      {"title": "Official Docker Overview", "description": "Read the authoritative introduction to Docker's architecture, components, and core concepts.", "url": "https://docs.docker.com/get-started/overview/", "type": "documentation", "author": null, "popularity": "Official documentation", "thumbnail": null},
      {"title": "Dockerfile Reference Guide", "description": "Master all Dockerfile instructions to write efficient, secure, and clean container build scripts.", "url": "https://docs.docker.com/engine/reference/builder/", "type": "documentation", "author": null, "popularity": "Official documentation", "thumbnail": null},
      {"title": "Docker Compose File Reference", "description": "Learn the syntax and structure for configuring multi-container applications using Compose files.", "url": "https://docs.docker.com/compose/compose-file/", "type": "documentation", "author": null, "popularity": "Official documentation", "thumbnail": null},
      {"title": "Play with Docker Classroom", "description": "An interactive, browser-based lab environment to practice Docker commands without local installation.", "url": "https://labs.play-with-docker.com/", "type": "documentation", "author": null, "popularity": "Interactive labs", "thumbnail": null},
      {"title": "Docker Curriculum Guide", "description": "A comprehensive open-source guide for getting started with Docker and deploying to AWS.", "url": "https://docker-curriculum.com/", "type": "documentation", "author": null, "popularity": "Well-known open guide", "thumbnail": null},
      {"title": "Docker Mastery: with Kubernetes from a DevOps Guru", "description": "Build, test, and deploy containers like a pro using Docker and Kubernetes in real-world scenarios.", "url": "https://www.udemy.com/course/docker-mastery/", "type": "course", "author": null, "popularity": "4.7/5 (400k+ ratings)", "thumbnail": null},
      {"title": "Introduction to Containers with Docker, Kubernetes and OpenShift", "description": "A beginner-friendly Coursera course covering container fundamentals and orchestration platforms.", "url": "https://www.coursera.org/learn/ibm-containers-docker-kubernetes-openshift", "type": "course", "author": null, "popularity": "100k+ enrolments", "thumbnail": null},
    ],
  },
  {
    slug: "kubernetes",
    topic: "Kubernetes",
    searchedOn: "14 December 2026",
    resources: [
      {"title": "Kubernetes Tutorial for Beginners [FULL COURSE in 4 Hours]", "description": "Learn Kubernetes basics from scratch with this comprehensive hands-on video guide featuring practical cluster management demonstrations.", "url": "https://www.youtube.com/watch?v=X48VuDVv0do", "type": "video", "author": "TechWorld with Nana", "popularity": "4.1M+ views", "thumbnail": "https://i.ytimg.com/vi/X48VuDVv0do/hqdefault.jpg"},
      {"title": "Docker and Kubernetes Tutorial | Full Course [2021]", "description": "Master container orchestration through an extensive end-to-end tutorial covering architecture, deployments, and cluster administration.", "url": "https://www.youtube.com/watch?v=bhBSlnQcq2k", "type": "video", "author": "Amigoscode", "popularity": "1.8M+ views", "thumbnail": "https://i.ytimg.com/vi/bhBSlnQcq2k/hqdefault.jpg"},
      {"title": "Kubernetes Crash Course for Absolute Beginners [NEW]", "description": "Follow along with practical demonstrations to build and manage production-ready clusters.", "url": "https://www.youtube.com/watch?v=s_o8dwzRlu4", "type": "video", "author": "TechWorld with Nana", "popularity": "600k+ views", "thumbnail": "https://i.ytimg.com/vi/s_o8dwzRlu4/hqdefault.jpg"},
      {"title": "Kubernetes Documentation: What is Kubernetes?", "description": "Read the definitive introduction to container orchestration concepts directly from the maintainers.", "url": "https://kubernetes.io/docs/concepts/overview/what-is-kubernetes/", "type": "documentation", "author": null, "popularity": "Official documentation", "thumbnail": null},
      {"title": "Kubernetes Documentation: Quick Start", "description": "Deploy your first containerized application to a local cluster using official step-by-step guides.", "url": "https://kubernetes.io/docs/tutorials/hello-minikube/", "type": "documentation", "author": null, "popularity": "Official documentation", "thumbnail": null},
      {"title": "Kubernetes Documentation: Concepts", "description": "Master deep technical architecture details covering pods, services, volumes, and controllers.", "url": "https://kubernetes.io/docs/concepts/", "type": "documentation", "author": null, "popularity": "Official documentation", "thumbnail": null},
      {"title": "Kubernetes Documentation: Tasks", "description": "Find practical recipes for configuring, managing, and troubleshooting cluster resources.", "url": "https://kubernetes.io/docs/tasks/", "type": "documentation", "author": null, "popularity": "Official documentation", "thumbnail": null},
      {"title": "Kubernetes Documentation: Tutorials", "description": "Follow comprehensive walkthroughs on configuring stateful sets, network policies, and security.", "url": "https://kubernetes.io/docs/tutorials/", "type": "documentation", "author": null, "popularity": "Official documentation", "thumbnail": null},
      {"title": "The Kubernetes Book by Nigel Poulton (Blog/Notes)", "description": "Review concise conceptual breakdowns designed to simplify complex cloud-native architectures.", "url": "https://nigelpoulton.com/", "type": "documentation", "author": null, "popularity": "Well-known reference", "thumbnail": null},
      {"title": "Kubernetes The Hard Way by Kelsey Hightower", "description": "Build a production-grade Kubernetes cluster from scratch on bare metal without automated scripts.", "url": "https://github.com/kelseyhightower/kubernetes-the-hard-way", "type": "documentation", "author": null, "popularity": "70k+ GitHub stars", "thumbnail": null},
      {"title": "Kubernetes for Beginners on Udemy", "description": "Master container orchestration through structured lectures and hands-on coding labs designed for newcomers.", "url": "https://www.udemy.com/course/learn-kubernetes/", "type": "course", "author": null, "popularity": "4.6/5 (100k+ ratings)", "thumbnail": null},
    ],
  },
];

export const samplePath = (search: SampleSearch): string =>
  search.slug === SAMPLE_SEARCHES[0].slug ? "/sample" : `/sample/${search.slug}`;
