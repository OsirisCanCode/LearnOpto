// A real LearnOpto search, saved so visitors can see results without an account.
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

export const SAMPLE_SEARCH = {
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
  ] satisfies SampleResource[],
};
