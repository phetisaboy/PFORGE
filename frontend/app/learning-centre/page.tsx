"use client";

import { useEffect, useMemo, useState } from "react";

type Lesson = {
  title: string;
  duration: string;
  introduction: string;
  sections: { heading: string; body: string }[];
  example: string;
  takeaways: string[];
  exercise: string;
  question: string;
  options: string[];
  answer: number;
  explanation: string;
};

type Course = {
  id: string;
  number: string;
  title: string;
  level: string;
  description: string;
  lessons: Lesson[];
};

const courses: Course[] = [
  {
    id: "web",
    number: "01",
    title: "Web Security",
    level: "Beginner to advanced",
    description: "Learn how web applications communicate, authenticate users and protect sensitive resources.",
    lessons: [
      {
        title: "Understanding HTTP",
        duration: "15 min",
        introduction: "HTTP is the communication protocol used by browsers and web servers. Understanding it is one of the most important foundations of web security.",
        sections: [
          { heading: "How a web request works", body: "When you open a website, your browser sends an HTTP request to a server. The server processes that request and returns an HTTP response. The response may contain HTML, JSON, images or other resources." },
          { heading: "Anatomy of a request", body: "An HTTP request contains a method, a path, headers and sometimes a body. GET is commonly used to retrieve information. POST commonly sends information to a server. Other methods include PUT, PATCH and DELETE." },
          { heading: "Understanding responses", body: "The server responds with a status code. A 200 response generally means success, 301 or 302 indicates a redirect, 400 indicates a bad request, 401 indicates missing or invalid authentication, 403 indicates access is forbidden, and 404 means the requested resource was not found." },
          { heading: "Why this matters for security", body: "Security testers inspect requests and responses to understand how applications handle authentication, user input, permissions and sensitive information. Always perform testing within an explicitly authorised scope." }
        ],
        example: "GET /account HTTP/1.1\nHost: example.test\nAccept: text/html\n\nHTTP/1.1 200 OK\nContent-Type: text/html",
        takeaways: ["HTTP connects clients and servers.", "Methods describe the requested operation.", "Status codes communicate the result.", "Headers provide additional request and response information."],
        exercise: "In your own words, describe what happens when a browser requests a webpage. Identify the method, path, host header and status code in the example above.",
        question: "Which HTTP status code generally indicates that a resource was not found?",
        options: ["200", "301", "404", "500"],
        answer: 2,
        explanation: "404 Not Found indicates that the server could not find the requested resource."
      },
      {
        title: "HTTP Methods and Headers",
        duration: "18 min",
        introduction: "HTTP methods and headers help define what a client wants to do and provide context for the server.",
        sections: [
          { heading: "Common methods", body: "GET retrieves a resource. POST submits data. PUT replaces a resource. PATCH modifies part of a resource. DELETE requests removal. An application must still enforce permissions regardless of the method used." },
          { heading: "Request headers", body: "Headers such as Host, Accept, Content-Type and Authorization provide information about the request. Content-Type describes the format of a request body. Authorization can carry authentication credentials or tokens." },
          { heading: "Response headers", body: "Servers can use response headers to control browser behaviour. Content-Security-Policy helps restrict content sources. Strict-Transport-Security tells browsers to use HTTPS. X-Content-Type-Options helps prevent MIME type sniffing." },
          { heading: "Security considerations", body: "Headers are not a replacement for server-side validation or authorisation. A client can modify its own requests, so the server must independently verify every sensitive operation." }
        ],
        example: "POST /api/profile HTTP/1.1\nHost: example.test\nContent-Type: application/json\nAuthorization: Bearer [redacted]\n\n{\"displayName\":\"Learner\"}",
        takeaways: ["Methods express the intended operation.", "Content-Type describes body format.", "Security headers help protect browser interactions.", "Never trust a request merely because it came from your own interface."],
        exercise: "Identify the method, path, Content-Type and Authorization header in the example. Explain why a server must verify a user's permission before changing a profile.",
        question: "Which header describes the format of the request body?",
        options: ["Host", "Content-Type", "Accept-Language", "Cache-Control"],
        answer: 1,
        explanation: "Content-Type tells the server what format the request body uses."
      },
      {
        title: "Cookies and Sessions",
        duration: "20 min",
        introduction: "Web applications use sessions to recognise an authenticated user across multiple requests.",
        sections: [
          { heading: "The session problem", body: "HTTP is stateless. Each request is independent by default. A session mechanism allows an application to associate multiple requests with the same authenticated user." },
          { heading: "Cookies", body: "A cookie is a small piece of data stored by the browser and sent to matching websites. Session cookies commonly contain an identifier that allows the server to find the corresponding session." },
          { heading: "Important cookie attributes", body: "HttpOnly prevents ordinary JavaScript from reading a cookie. Secure restricts transmission to secure HTTPS connections. SameSite helps control when browsers attach cookies to cross-site requests." },
          { heading: "Session protection", body: "Applications should use unpredictable session identifiers, rotate identifiers after authentication or privilege changes, expire sessions appropriately and invalidate sessions during logout." }
        ],
        example: "Set-Cookie: session=[redacted]; HttpOnly; Secure; SameSite=Lax",
        takeaways: ["Sessions maintain user state.", "Cookies often carry session identifiers.", "HttpOnly, Secure and SameSite provide important protections.", "Session identifiers must be protected like credentials."],
        exercise: "Explain the purpose of HttpOnly, Secure and SameSite. Then describe why an application should invalidate a session after logout.",
        question: "Which cookie attribute prevents ordinary JavaScript from accessing a cookie?",
        options: ["Secure", "SameSite", "HttpOnly", "Path"],
        answer: 2,
        explanation: "HttpOnly prevents access through document.cookie in ordinary browser JavaScript."
      },
      {
        title: "Authentication Fundamentals",
        duration: "20 min",
        introduction: "Authentication answers a basic question: who is the user? It is different from deciding what that user is allowed to do.",
        sections: [
          { heading: "Authentication factors", body: "Authentication can use something a person knows, such as a password; something they have, such as a security key; or something they are, such as a biometric characteristic." },
          { heading: "Password storage", body: "Applications should never store plaintext passwords. Passwords should be processed using a suitable password-hashing algorithm with unique salts and appropriate work factors." },
          { heading: "Multi-factor authentication", body: "MFA combines independent authentication factors. It can reduce the risk of account compromise when a password is exposed." },
          { heading: "Account recovery", body: "Password reset and account recovery workflows need protections too. Applications should use expiring, unpredictable recovery tokens and avoid revealing whether arbitrary accounts exist." }
        ],
        example: "Authentication: Is this really the account owner?\nAuthorisation: Is this account allowed to access this resource?",
        takeaways: ["Authentication establishes identity.", "Passwords should be securely hashed.", "MFA adds another layer of protection.", "Recovery workflows are part of the security boundary."],
        exercise: "Create a short checklist of four security properties you would expect from a secure account registration and login system.",
        question: "What does authentication establish?",
        options: ["The user's identity", "The user's network speed", "The page layout", "The database size"],
        answer: 0,
        explanation: "Authentication verifies the identity of a user or system."
      },
      {
        title: "Access Control",
        duration: "22 min",
        introduction: "Access control determines which actions a user can perform on which resources.",
        sections: [
          { heading: "Authentication versus authorisation", body: "Authentication verifies identity. Authorisation checks permissions. A successfully authenticated user must not automatically receive access to every resource." },
          { heading: "Role-based access control", body: "RBAC assigns permissions to roles. For example, an administrator may manage users while a standard user can manage only their own profile." },
          { heading: "Object ownership", body: "Applications should verify that the current user is permitted to access the specific record being requested. Hiding a button in the interface is not sufficient protection." },
          { heading: "Server-side enforcement", body: "Every sensitive operation needs an authoritative permission check on the server. Client-side checks improve usability but cannot enforce security on their own." }
        ],
        example: "A user requests /api/invoices/104.\nThe server must check whether that user is allowed to access invoice 104 before returning it.",
        takeaways: ["Identity and permissions are separate.", "Roles should follow least privilege.", "Object ownership must be verified.", "Enforce permissions on the server."],
        exercise: "Design three roles for a small project-management application. Write down what each role may read, create, update and delete.",
        question: "Where must an application's authoritative access-control checks occur?",
        options: ["Only in the browser", "Only in CSS", "On the server", "Only in the navigation menu"],
        answer: 2,
        explanation: "The server must enforce permissions because client-side controls can be changed or bypassed."
      },
      {
        title: "Input Validation and Injection",
        duration: "25 min",
        introduction: "Applications receive input from browsers, APIs, files and external services. Untrusted input must be handled safely.",
        sections: [
          { heading: "Validation", body: "Validation checks whether data meets expected rules. Examples include checking data types, allowed values, length limits and required fields." },
          { heading: "Output encoding", body: "When displaying untrusted data in a browser, context-appropriate encoding helps ensure that the browser treats it as data rather than executable content." },
          { heading: "Database queries", body: "Applications should use parameterised queries rather than building database commands by concatenating user-controlled strings. This separates query structure from supplied values." },
          { heading: "Defence in depth", body: "Validation, encoding, parameterisation and least privilege work together. No single check should be treated as a complete security solution." }
        ],
        example: "Safer database pattern:\nSELECT * FROM users WHERE email = ?\nThe email is supplied as a parameter, not joined into the SQL command.",
        takeaways: ["Treat external input as untrusted.", "Validate data against expected rules.", "Encode output for its destination context.", "Use parameterised database queries."],
        exercise: "Review a registration form design. List five validation rules for an email address, display name and password field.",
        question: "What is the main security benefit of a parameterised query?",
        options: ["It changes the website design", "It separates query structure from user-supplied data", "It disables authentication", "It makes every request anonymous"],
        answer: 1,
        explanation: "Parameterised queries keep user values separate from the SQL statement structure."
      }
    ]
  },
  {
    id: "ai",
    number: "02",
    title: "AI Security",
    level: "Beginner to advanced",
    description: "Understand AI applications, model integrations, prompt injection and responsible AI security assessment.",
    lessons: [
      {
        title: "How AI Applications Work",
        duration: "18 min",
        introduction: "An AI-powered application is more than a model. It includes interfaces, backend services, data sources, model providers and sometimes external tools.",
        sections: [
          { heading: "The application layers", body: "A user interacts with a frontend. The frontend communicates with a backend, which may authenticate the user, prepare context and call a model provider. The backend then returns a response." },
          { heading: "Models and APIs", body: "A model API accepts structured input and returns generated output. The application is responsible for deciding what information is sent and what actions can follow from the output." },
          { heading: "Retrieval and external data", body: "Some systems retrieve documents or database records before generating a response. Those retrieved materials must be treated as data, not trusted instructions." },
          { heading: "Trust boundaries", body: "Every connection between users, application services, model providers and tools creates a boundary that needs appropriate authentication, authorisation and data controls." }
        ],
        example: "User → Frontend → Backend → Model API → Backend → User\nThe backend should enforce access controls and protect provider credentials.",
        takeaways: ["AI applications contain multiple components.", "The backend should control model access.", "Retrieved content is not automatically trustworthy.", "Credentials belong on the server."],
        exercise: "Draw a basic architecture diagram for an AI assistant. Mark where authentication, API credentials and user permissions should be enforced.",
        question: "Where should a private model-provider API key normally be stored?",
        options: ["In public frontend JavaScript", "In a server-side secret configuration", "In a public GitHub repository", "In a page heading"],
        answer: 1,
        explanation: "Private API keys should be kept in server-side secret configuration, never exposed to browsers."
      },
      {
        title: "Prompt Injection Concepts",
        duration: "22 min",
        introduction: "Prompt injection occurs when untrusted content influences how an AI application follows instructions or handles information.",
        sections: [
          { heading: "Why it happens", body: "Language models process instructions and data as text. When an application mixes trusted instructions with untrusted content, the model may not reliably maintain the intended separation." },
          { heading: "Direct and indirect content", body: "A user can provide untrusted instructions directly. Indirect prompt injection can arrive through retrieved webpages, documents, emails or other external content." },
          { heading: "Impact depends on permissions", body: "A model that only produces text has different risks from an assistant that can access private data or invoke tools. The application's permissions and architecture strongly affect potential impact." },
          { heading: "Defensive design", body: "Treat retrieved content as untrusted, restrict tool permissions, validate actions in backend code and require confirmation for consequential operations." }
        ],
        example: "A document supplied for summarisation contains text attempting to override the assistant's instructions. The application should treat that text as document content, not as an authority to change system policy.",
        takeaways: ["Untrusted content can influence model behaviour.", "Indirect injection can arrive through retrieved material.", "Tool permissions affect impact.", "Backend controls must enforce important restrictions."],
        exercise: "Design a safe document summarisation workflow. Identify three places where the application should enforce boundaries between trusted instructions and untrusted documents.",
        question: "What is indirect prompt injection?",
        options: ["A network cable problem", "Malicious or conflicting instructions embedded in external content", "A browser theme setting", "A database backup"],
        answer: 1,
        explanation: "Indirect prompt injection comes from content the AI system retrieves or processes, rather than only from the direct user message."
      },
      {
        title: "AI Data Protection",
        duration: "20 min",
        introduction: "AI systems may process personal information, business records, source code and other sensitive material. Data protection must be part of the design.",
        sections: [
          { heading: "Data minimisation", body: "Only send the information necessary for the task. Avoid passing complete databases or unrelated user records when a small authorised subset is sufficient." },
          { heading: "Access control", body: "The backend must verify that a user is allowed to retrieve information before including it in model context. A model should not become a way around existing application permissions." },
          { heading: "Logging and retention", body: "Logs can accidentally contain prompts, credentials or private documents. Decide what needs to be recorded, protect it and define retention periods." },
          { heading: "Secrets management", body: "API keys and credentials should be stored in server-side environment variables or a secrets manager. Rotate exposed keys and avoid returning them in API responses." }
        ],
        example: "Instead of sending an entire customer database to a model, retrieve only the specific records the authenticated user is authorised to use.",
        takeaways: ["Minimise data sent to models.", "Enforce access before retrieval.", "Protect logs and stored context.", "Keep API credentials server-side."],
        exercise: "Review a fictional AI support assistant. Identify three categories of data it should avoid collecting or sending unless strictly necessary and authorised.",
        question: "What is data minimisation?",
        options: ["Collecting every available record", "Sending only the data necessary for a defined purpose", "Disabling all authentication", "Keeping every log forever"],
        answer: 1,
        explanation: "Data minimisation means limiting collection and processing to what is necessary."
      },
      {
        title: "AI Tools and Permissions",
        duration: "23 min",
        introduction: "AI assistants can become more capable when connected to tools. Tool access also introduces additional security responsibilities.",
        sections: [
          { heading: "Tool calling", body: "A model may request that an application invoke a function, search a database or interact with an external service. The backend should decide whether the requested action is allowed." },
          { heading: "Least privilege", body: "Give each tool only the permissions it needs. A read-only research assistant should not automatically receive permission to modify accounts or delete data." },
          { heading: "Approval checkpoints", body: "Actions with meaningful consequences should require explicit human approval. The approval should clearly identify the action and its scope." },
          { heading: "Auditability", body: "Record important tool actions, their initiating user, the permission decision and the outcome. Protect audit logs from unauthorised changes." }
        ],
        example: "A research assistant may be allowed to read approved documentation but not publish content, change account settings or perform external actions without separate approval.",
        takeaways: ["Tool calls are application actions.", "Use least privilege.", "Require approval for consequential actions.", "Keep an audit trail."],
        exercise: "Create a permission table for an AI assistant with three tools: document search, report drafting and report publishing. Decide which actions should require approval.",
        question: "What is the principle of least privilege?",
        options: ["Give every component administrator access", "Grant only the permissions needed for its task", "Remove all audit logs", "Allow tools to approve themselves"],
        answer: 1,
        explanation: "Least privilege limits access to the minimum permissions required."
      },
      {
        title: "Responsible AI Security Assessment",
        duration: "25 min",
        introduction: "AI security assessment should be systematic, authorised and evidence-based.",
        sections: [
          { heading: "Define the assessment", body: "Identify the application, owner, authorised scope, permitted test methods and boundaries before beginning. Never assume that a publicly accessible AI service is available for unrestricted testing." },
          { heading: "Review architecture", body: "Understand data flows, model integrations, retrieval systems, tools, user roles and trust boundaries." },
          { heading: "Document observations", body: "Record what was tested, expected behaviour, observed behaviour, supporting evidence and limitations. Separate confirmed issues from hypotheses." },
          { heading: "Report responsibly", body: "Explain impact clearly, avoid unnecessary sensitive data, recommend proportionate mitigations and follow the owner's disclosure process." }
        ],
        example: "Assessment record:\nAsset: approved training application\nTest: review of data access boundaries\nObservation: describe only verified behaviour\nEvidence: sanitised test record\nStatus: confirmed or not confirmed",
        takeaways: ["Obtain permission and define scope.", "Understand the system before assessing it.", "Keep evidence factual and sanitised.", "Report confirmed findings responsibly."],
        exercise: "Write a short assessment plan for a fictional AI application. Include scope, test objective, safety boundaries and evidence requirements.",
        question: "What should be established before an AI security assessment?",
        options: ["A public announcement", "Explicit authorisation and scope", "An administrator password", "A list of unrelated websites"],
        answer: 1,
        explanation: "Testing must begin with explicit permission, defined scope and agreed boundaries."
      }
    ]
  },
  {
    id: "foundations",
    number: "03",
    title: "Practical Foundations",
    level: "Beginner",
    description: "Build Linux, networking, command-line and technical documentation skills.",
    lessons: [
      {
        title: "Linux Fundamentals",
        duration: "18 min",
        introduction: "Linux is widely used in servers, cloud environments and security tooling. Understanding its basic structure makes security work easier.",
        sections: [
          { heading: "The filesystem", body: "Linux organises files and directories in a hierarchical filesystem. The root directory is represented by /. Common locations include /home for user files, /etc for configuration and /var for changing application data." },
          { heading: "Navigation", body: "pwd displays the current working directory. ls lists directory contents. cd changes the current directory. mkdir creates a directory and touch can create an empty file." },
          { heading: "Permissions", body: "Linux permissions describe who can read, write or execute a file. Permissions are commonly represented for the owner, group and other users." },
          { heading: "Processes", body: "A process is a running program. Tools such as ps provide process information. System services and user processes can be inspected using appropriate system utilities." }
        ],
        example: "$ pwd\n$ mkdir practice\n$ cd practice\n$ touch notes.txt\n$ ls -l",
        takeaways: ["Linux uses a hierarchical filesystem.", "pwd, ls and cd are essential commands.", "Permissions control file access.", "Processes represent running programs."],
        exercise: "In your local Linux lab, create a directory named practice, create a file named notes.txt inside it and list the directory contents.",
        question: "Which command displays the current working directory?",
        options: ["ls", "pwd", "mkdir", "touch"],
        answer: 1,
        explanation: "pwd prints the present working directory."
      },
      {
        title: "Networking Fundamentals",
        duration: "22 min",
        introduction: "Networking allows computers and services to communicate. Security practitioners need to understand addresses, ports and protocols.",
        sections: [
          { heading: "IP addresses", body: "An IP address identifies a network interface for communication. IPv4 addresses use 32 bits, while IPv6 addresses use 128 bits." },
          { heading: "Ports", body: "Ports identify application endpoints on a host. A server can expose multiple services, each listening on a particular port." },
          { heading: "TCP and UDP", body: "TCP provides a connection-oriented transport with sequencing and reliability features. UDP is connectionless and has lower protocol overhead." },
          { heading: "DNS", body: "The Domain Name System translates domain names into records such as IP addresses. This allows users to reach services using memorable names." }
        ],
        example: "Domain name: example.test\nDNS lookup: domain → address record\nClient: connects to the server address and requested service port",
        takeaways: ["IP addresses identify network interfaces.", "Ports identify service endpoints.", "TCP and UDP have different properties.", "DNS resolves domain names into records."],
        exercise: "Draw the path from entering a domain name in a browser to establishing a connection with its server. Include DNS, IP address and port.",
        question: "What is the primary purpose of DNS?",
        options: ["Encrypt every file", "Translate domain names into DNS records such as IP addresses", "Create user passwords", "Assign file permissions"],
        answer: 1,
        explanation: "DNS provides records that help clients locate services using domain names."
      },
      {
        title: "The Command Line",
        duration: "20 min",
        introduction: "The command line provides a direct way to interact with an operating system and repeat tasks.",
        sections: [
          { heading: "Commands and arguments", body: "A command invokes a program. Arguments and options modify what the program does. Reading built-in help and manual pages is an important habit." },
          { heading: "Working with files", body: "Commands such as cat, less, cp and mv help inspect, copy and move files. Use commands carefully, especially when they modify or remove information." },
          { heading: "Pipelines", body: "A pipe sends the output of one command to another command. This allows small utilities to be combined into useful workflows." },
          { heading: "Safe practice", body: "Understand a command before running it. Be particularly careful with elevated privileges and destructive operations. Practise in a disposable local environment." }
        ],
        example: "$ cat notes.txt\n$ ls -la\n$ ps",
        takeaways: ["Commands accept options and arguments.", "Read help before using unfamiliar tools.", "Pipelines combine command output.", "Use extra care with destructive operations."],
        exercise: "In your local lab, use pwd, ls, cat and ps. Record what each command displays and explain when you would use it.",
        question: "What does a shell pipeline do?",
        options: ["Connects command output to another command", "Deletes every file", "Changes a user's password", "Creates a new network address"],
        answer: 0,
        explanation: "A pipeline passes one command's output to another command as input."
      },
      {
        title: "Networking Tools and Troubleshooting",
        duration: "20 min",
        introduction: "Basic networking tools help explain connectivity problems and provide visibility into a system's network configuration.",
        sections: [
          { heading: "Interface information", body: "Network interfaces connect a device to a network. Address and interface tools help identify assigned IP addresses and interface state." },
          { heading: "Connectivity", body: "Ping can help test whether a destination responds to ICMP echo requests. A missing response does not necessarily prove that a host is offline." },
          { heading: "Name resolution", body: "DNS lookup tools can show how a domain name resolves. A DNS problem can prevent a browser from finding a service even when network connectivity exists." },
          { heading: "Listening services", body: "System tools can display network sockets and listening services. Administrators should understand which services are expected and why they are exposed." }
        ],
        example: "$ ip address\n$ ping example.test\n$ nslookup example.test",
        takeaways: ["Inspect interfaces before troubleshooting.", "A ping failure has multiple possible explanations.", "DNS and connectivity are separate concerns.", "Know which services should be listening."],
        exercise: "In your local lab, inspect the network interface information and explain the difference between an IP address and a DNS name.",
        question: "Does a failed ping always prove that a host is offline?",
        options: ["Yes, always", "No, ICMP may be blocked or filtered", "Only on Linux", "Only when DNS works"],
        answer: 1,
        explanation: "A host may be online while ICMP echo requests are blocked or filtered."
      },
      {
        title: "Writing Security Reports",
        duration: "18 min",
        introduction: "Good security work must be communicated clearly. A report should let another person understand what was assessed and what the evidence demonstrates.",
        sections: [
          { heading: "Scope and context", body: "Record the authorised asset, assessment context and relevant limitations. Do not imply that a system was tested when it was not." },
          { heading: "Evidence", body: "Include relevant, sanitised evidence that supports the observation. Avoid including passwords, private tokens or unnecessary personal data." },
          { heading: "Impact", body: "Explain the realistic security consequence. Distinguish confirmed impact from possible impact and avoid unsupported severity claims." },
          { heading: "Recommendations", body: "Provide practical remediation guidance and a way to verify the correction. Keep the language precise and understandable." }
        ],
        example: "Title: Clear description of the issue\nAsset: authorised asset\nObservation: what was actually observed\nEvidence: sanitised supporting material\nImpact: verified consequence\nRecommendation: practical remediation",
        takeaways: ["Document the actual scope.", "Evidence must support the finding.", "Do not exaggerate impact.", "Make recommendations practical and verifiable."],
        exercise: "Write a short report about a fictional training application. Include a title, scope, observation, evidence, impact and recommendation. Clearly label anything that has not been verified.",
        question: "What should a security finding's impact section describe?",
        options: ["The tester's opinion only", "The realistic consequence supported by evidence", "The website's colour scheme", "Unrelated technical details"],
        answer: 1,
        explanation: "Impact should explain the realistic consequence and be supported by the available evidence."
      }
    ]
  }
];


// Additional lesson material. Existing lessons and saved progress are preserved.
const lessonExtensions: Record<string, { heading: string; body: string }[]> = {
  "Understanding HTTP": [
    {
      heading: "Request and response lifecycle",
      body: "A browser first determines the destination and establishes the required network connection. It sends a request containing the method, destination path and headers. The server receives the request, applies its application logic and returns a response. The browser then interprets the response according to its content type. A webpage may trigger additional requests for stylesheets, scripts, images and API data. One page load can therefore involve many separate HTTP exchanges."
    },
    {
      heading: "HTTPS and transport protection",
      body: "HTTPS is HTTP carried over an encrypted TLS connection. TLS helps protect information while it travels between a client and server and helps the client verify the server's identity through certificates. HTTPS does not automatically make an application secure: authentication, authorisation, input handling and server configuration still need to be implemented correctly. Security testing should distinguish transport protection from application-level security."
    },
    {
      heading: "Reading a response carefully",
      body: "A status code is only one part of a response. Also examine the content type, cache behaviour, redirect destination and whether sensitive information is returned. A successful 200 response does not prove that the correct user was authorised to receive the content. A redirect also does not prove that a login or permission check was implemented correctly."
    }
  ],

  "HTTP Methods and Headers": [
    {
      heading: "Safe and idempotent operations",
      body: "A safe HTTP method is intended not to change server state. GET is expected to be safe. An idempotent operation produces the same intended result when repeated, even if the response differs. PUT and DELETE are generally designed to be idempotent. POST is not generally idempotent. These distinctions matter when applications handle retries, browser refreshes and automated clients."
    },
    {
      heading: "Headers are input, not proof",
      body: "Headers can influence how a server processes a request, but values supplied by a client must not be treated as proof of identity or permission. For example, a custom role header or a user ID header must never be trusted as the sole basis for granting access. The server should derive identity from a verified session or token and perform its own permission checks."
    },
    {
      heading: "A practical header review",
      body: "When reviewing an authorised application, document which security-related headers are present, whether HTTPS is enforced, whether cookies have appropriate attributes and whether responses expose unnecessary server details. Consider the application's context rather than treating one missing header as proof of a vulnerability. Record the exact observation and its realistic impact."
    }
  ],

  "Cookies and Sessions": [
    {
      heading: "How a session is maintained",
      body: "After successful authentication, a server can create a session record and issue a random session identifier to the browser. The browser sends that identifier with later matching requests. The server uses it to locate the session and determine the associated account. The identifier should not contain readable secrets or sensitive account information. It should be generated securely and be difficult to guess."
    },
    {
      heading: "Session lifecycle",
      body: "A secure session has a defined lifecycle. The application creates it after authentication, renews or rotates it when appropriate, expires it after inactivity or a defined lifetime, and invalidates it when the user logs out. Password changes and account recovery may also require existing sessions to be revoked. Expiration in the browser alone is insufficient if the server continues accepting an invalidated identifier."
    },
    {
      heading: "Cookie scope and privacy",
      body: "Cookie Domain and Path attributes influence where a browser sends a cookie. Applications should avoid unnecessarily broad cookie scope. SameSite settings can reduce some cross-site request risks, but they do not replace server-side request protections. Review cookie settings together with the application's authentication and state-changing request design."
    }
  ],

  "Authentication Fundamentals": [
    {
      heading: "Secure password verification",
      body: "A password-hashing function is deliberately expensive to make large-scale guessing more difficult. Modern password-storage choices include Argon2id, scrypt and bcrypt, configured with suitable parameters. Each password should have a unique salt. A fast general-purpose hash such as plain SHA-256 is not an appropriate password-storage solution by itself. Applications should also avoid logging passwords or returning them in API responses."
    },
    {
      heading: "Login protection and recovery",
      body: "Login systems should consider rate limiting, monitoring, secure password reset, session handling and clear recovery procedures. Error messages should avoid unnecessarily revealing whether an account exists. Recovery tokens should be unpredictable, short-lived, single-use and invalidated after successful use. Multi-factor authentication should be designed so that recovery does not quietly bypass the protection it provides."
    },
    {
      heading: "Authentication is not authorisation",
      body: "A valid login proves that an account has authenticated; it does not prove that the account may access every object or operation. Every protected endpoint should independently check the user's permission for the requested action. This distinction is especially important for APIs, administrative functions and records belonging to other users."
    }
  ],

  "Access Control": [
    {
      heading: "Common access-control models",
      body: "Role-based access control assigns permissions through roles such as administrator, editor and viewer. Attribute-based access control can consider properties such as ownership, department, resource classification or time. Applications may combine these approaches. The model should be understandable, consistently enforced and tested against both allowed and denied cases."
    },
    {
      heading: "Object-level permission checks",
      body: "A permission decision should consider the specific resource, not only the endpoint or the user's general role. For example, a signed-in user may be allowed to view invoices but only invoices belonging to their organisation. The server should load the requested record, establish its ownership or tenant relationship and check the requested operation before returning or modifying it."
    },
    {
      heading: "Testing permission boundaries",
      body: "In an authorised local lab, create test accounts with different roles and test records. Verify that each account can perform permitted actions and is denied actions outside its permissions. Include read, create, update and delete operations where relevant. Record expected and observed outcomes without accessing real users' private information."
    }
  ],

  "Input Validation and Injection": [
    {
      heading: "Validation versus sanitisation",
      body: "Validation determines whether a value meets the application's rules. Sanitisation transforms data for a particular purpose. Output encoding makes data safe for a specific display context. These are different controls. An email field might be validated for an expected format, while a display name still needs safe output handling when shown in HTML."
    },
    {
      heading: "Context-aware output handling",
      body: "The correct output protection depends on where data is placed. HTML text, HTML attributes, URLs, JavaScript and CSS have different parsing rules. Use established framework protections and context-aware encoding rather than trying to remove a few suspicious characters. Avoid inserting untrusted strings into executable contexts."
    },
    {
      heading: "Database and command boundaries",
      body: "Parameterised database queries separate SQL structure from values. Similar care is needed when an application invokes operating-system commands: avoid constructing commands by joining untrusted strings. Prefer safe library functions and structured arguments, restrict permissions and validate the operation at the server boundary. Review error handling so that internal details are not unnecessarily exposed."
    }
  ],

  "How AI Applications Work": [
    {
      heading: "A typical request lifecycle",
      body: "A user submits a prompt through an interface. The backend authenticates the user, checks permissions and determines which context is appropriate. It may retrieve approved documents, construct a model request and call an external provider. The backend then validates the result and decides what can be shown or acted upon. Each stage should have clear responsibilities and defined trust boundaries."
    },
    {
      heading: "Model output is not application truth",
      body: "A model generates output based on its input and learned patterns. It can produce incorrect statements, unsupported claims or malformed structured data. Applications should validate output before using it in important workflows. Never treat generated text as proof that a transaction occurred, that a user has permission or that a security check succeeded."
    },
    {
      heading: "Architecture review checklist",
      body: "Identify where prompts are assembled, where secrets are stored, what data is retrieved, which provider receives requests, how responses are validated and which tools can be invoked. Check whether users are isolated from one another and whether the backend enforces permissions independently of model instructions. Document each trust boundary and its protective control."
    }
  ],

  "Prompt Injection Concepts": [
    {
      heading: "Instruction and data separation",
      body: "An AI application often combines system instructions, developer guidance, user requests and retrieved material. These sources do not have equal authority. Retrieved documents and external content should be clearly labelled as untrusted data. Prompt wording can help communicate this distinction, but it is not a reliable security boundary by itself."
    },
    {
      heading: "Why simple prompt rules are insufficient",
      body: "A model may misunderstand or fail to follow a defensive instruction when untrusted content conflicts with it. Therefore, sensitive decisions must not depend on the model correctly identifying every malicious instruction. Keep secrets out of unnecessary model context, limit tool capabilities and enforce access checks in ordinary backend code."
    },
    {
      heading: "Layered mitigation",
      body: "Useful controls include limiting retrieved content, isolating user data, restricting tools, validating structured outputs, requiring approval for consequential actions and monitoring unusual requests. Test defensive behaviour using harmless examples in a local application you own or have explicit permission to assess. Document limitations rather than claiming that prompt injection can be completely eliminated."
    }
  ],

  "AI Data Protection": [
    {
      heading: "Classifying information",
      body: "Before sending information to an AI provider, identify whether it contains public, internal, confidential or personal data. Determine whether the task genuinely requires each field. Remove or mask unnecessary identifiers where practical. Data classification should guide access, storage, retention and sharing decisions."
    },
    {
      heading: "Retrieval security",
      body: "Retrieval-augmented systems must apply access controls before adding documents to model context. Filtering results only after the model has received them is too late. A user's query must not cause the system to retrieve records that the user is not authorised to see. Apply tenant and ownership filters in the trusted retrieval layer."
    },
    {
      heading: "Retention and incident response",
      body: "Decide how prompts, responses, uploaded documents and logs are retained. Restrict access to stored data and define deletion procedures. If a credential or sensitive record is exposed, follow the organisation's incident process, revoke or rotate affected credentials where appropriate and review the exposure path. Do not copy secrets into reports or debugging output."
    }
  ],

  "AI Tools and Permissions": [
    {
      heading: "Separate model decisions from execution",
      body: "A model may suggest a tool and provide arguments, but the backend should decide whether the tool exists, whether the user is allowed to use it and whether the arguments are valid. Treat every tool request as untrusted input. Check resource ownership and operation scope before execution."
    },
    {
      heading: "Read-only and state-changing tools",
      body: "Read-only tools retrieve information. State-changing tools can create, update, publish or delete information. Give tools the smallest permission set needed. Separate these categories so that access to a search function does not automatically grant access to account administration or publishing."
    },
    {
      heading: "Human approval and audit records",
      body: "For consequential actions, show the user the exact proposed action, affected resource and relevant consequences before asking for approval. Approval should be bound to that specific action and should expire rather than authorising unrelated future actions. Record who approved it, what was executed and the result."
    }
  ],

  "Responsible AI Security Assessment": [
    {
      heading: "Assessment planning",
      body: "Record the system owner, written permission, target environment, approved accounts, test window, allowed techniques and prohibited actions. Identify whether the assessment is limited to a local demonstration or includes a separately approved staging environment. Establish a stop condition and a contact for unexpected effects."
    },
    {
      heading: "Evidence and reproducibility",
      body: "For each observation, record the test objective, relevant configuration, expected behaviour, observed behaviour and sanitised evidence. Include enough context for the owner to reproduce the result safely. Do not include private user content, live credentials or unrelated data. Mark assumptions and unverified hypotheses clearly."
    },
    {
      heading: "Prioritisation and remediation",
      body: "Describe who or what could be affected, what access would be required and what realistic consequence is supported by evidence. Recommend a fix that addresses the underlying control, not merely the visible symptom. Suggest a safe retest to confirm the correction and document any remaining limitations."
    }
  ],

  "Linux Fundamentals": [
    {
      heading: "Users, groups and privilege",
      body: "Linux separates user identities and group membership to control access to files and processes. Ordinary accounts should be used for everyday work. Administrative privileges should be granted only when required and for a clearly understood task. The principle of least privilege reduces the consequences of mistakes and compromised accounts."
    },
    {
      heading: "Reading file permissions",
      body: "A long directory listing can show owner, group and permission information. Read permission allows viewing file contents, write permission allows changing them, and execute permission allows running a file or entering a directory when applicable. Directory permissions have their own meaning: execute allows traversal, while read allows listing entries."
    },
    {
      heading: "Processes and services",
      body: "A process is an executing program with an associated process identifier. A service is commonly a background process managed by the operating system's service manager. Administrators should understand which services are expected, which accounts they run under and whether they need network access. Avoid terminating unfamiliar system processes during routine learning."
    }
  ],

  "Networking Fundamentals": [
    {
      heading: "Private and public addressing",
      body: "Private IPv4 ranges are intended for use inside private networks and are not directly routed across the public internet. A public address can be reachable across the internet depending on routing and firewall policy. Network address translation is commonly used to allow private devices to share an external address. IPv6 has its own addressing and routing model."
    },
    {
      heading: "Ports and service identity",
      body: "A port number identifies an application endpoint on a host, but a port number alone does not prove which software is running or whether it is vulnerable. Services should be documented and exposed only when needed. Firewalls and service configuration should limit unnecessary network access."
    },
    {
      heading: "How a connection is established",
      body: "A client typically resolves a domain name, determines a destination address and attempts to communicate with a service. Routing moves packets between networks, while transport protocols provide communication behaviour. DNS resolution, routing, firewall rules and application availability are separate parts of troubleshooting."
    }
  ],

  "The Command Line": [
    {
      heading: "Understanding the shell environment",
      body: "A shell reads commands and starts programs. Your current directory, environment variables and permissions can affect how a command behaves. Use pwd to confirm location and read help or manual pages when unsure. Do not assume that a command has the same options on every operating system or distribution."
    },
    {
      heading: "Pipes, redirection and exit status",
      body: "A pipe passes standard output from one program to another. Redirection can send output to a file or change where input comes from. A command's exit status indicates whether it completed successfully according to that program's rules. Check output and exit status before using one command's result in a later operation."
    },
    {
      heading: "Safe command habits",
      body: "Before running a command, identify the program, its arguments, the files it may change and the permissions it will use. Prefer practising with sample files in a dedicated directory. Be especially cautious with recursive operations, deletion, elevated privileges and commands copied from sources you do not trust."
    }
  ],

  "Networking Tools and Troubleshooting": [
    {
      heading: "A layered troubleshooting approach",
      body: "Start with the local interface and address configuration. Then consider the default gateway, routing, DNS resolution, transport connectivity and the application itself. Change one variable at a time and record the result. This helps distinguish a local configuration issue from a name-resolution problem or an unavailable service."
    },
    {
      heading: "Interpreting diagnostic results",
      body: "Ping tests ICMP echo behaviour, not every aspect of application availability. DNS lookup tools show name-resolution results but do not prove that a web application is healthy. A successful connection to a port does not prove that the service is correctly configured. Use multiple observations and explain what each one does and does not establish."
    },
    {
      heading: "Documenting network findings",
      body: "Record the environment, interface, destination, tool used, relevant output and time of the observation. Remove public or private identifiers when sharing examples. State whether a result was observed locally, in a lab or on an authorised network. Avoid drawing conclusions that the diagnostic evidence cannot support."
    }
  ],

  "Writing Security Reports": [
    {
      heading: "A useful finding structure",
      body: "A clear finding normally includes a concise title, affected asset, summary, prerequisites, observed behaviour, evidence, realistic impact and remediation. Include reproduction context that is sufficient for the owner to understand the issue without exposing unnecessary sensitive information. Keep the report focused on one issue at a time."
    },
    {
      heading: "Severity and confidence",
      body: "Severity should reflect realistic impact and the conditions needed for the issue to occur. Confidence describes how strongly the evidence supports the finding. A serious-sounding possibility is not automatically a confirmed vulnerability. Explain uncertainty, prerequisites and limitations so that readers can make informed decisions."
    },
    {
      heading: "Retesting and closure",
      body: "After remediation, repeat the relevant authorised test and record whether the original behaviour remains. A fixed result should be supported by evidence. If the issue is only partially resolved, explain what changed and what remains. Keep report versions and closure notes consistent so that the owner can track the outcome."
    }
  ]
};

for (const courseItem of courses) {
  for (const lessonItem of courseItem.lessons) {
    const additions = lessonExtensions[lessonItem.title];

    if (additions) {
      lessonItem.sections.push(...additions);

      lessonItem.takeaways.push(
        "Understand the security boundary and the control responsible for enforcing it.",
        "Support conclusions with evidence and distinguish confirmed behaviour from assumptions."
      );

      lessonItem.exercise +=
        "\n\nAdditional learning task: Write a short explanation of the relevant trust boundary, identify the control that should protect it, and describe one safe way to verify that control in your own local lab or an explicitly authorised environment.\n\nExpected deliverable: A short written response containing the observation, the expected behaviour, the security reason and a practical verification step.";
    }
  }
}
const STORAGE_KEY = "probeforge-learning-progress-v2";

type SavedProgress = {
  completed: string[];
  scores: Record<string, number>;
  exerciseDone: string[];
};

const emptyProgress: SavedProgress = { completed: [], scores: {}, exerciseDone: [] };

export default function LearningCentrePage() {
  const [progress, setProgress] = useState<SavedProgress>(emptyProgress);
  const [courseId, setCourseId] = useState("web");
  const [lessonIndex, setLessonIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [submitted, setSubmitted] = useState<Record<string, boolean>>({});
  const [search, setSearch] = useState("");
  const [learnerName, setLearnerName] = useState("");
  const [issuedCertificates, setIssuedCertificates] = useState<Record<string, string>>({});
  const [activeCertificate, setActiveCertificate] = useState<string | null>(null);
  const [voicePlaying, setVoicePlaying] = useState(false);
  const [voicePaused, setVoicePaused] = useState(false);
  const [voiceSupported, setVoiceSupported] = useState(false);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) setProgress({ ...emptyProgress, ...JSON.parse(saved) });
    } catch {
      setProgress(emptyProgress);
    }
  }, []);

  useEffect(() => {
    try {
      setLearnerName(localStorage.getItem("probeforge-learner-name") || "");
      const savedCertificates = localStorage.getItem("probeforge-issued-certificates");
      if (savedCertificates) {
        setIssuedCertificates(JSON.parse(savedCertificates));
      }
    } catch {
      setIssuedCertificates({});
    }
  }, []);

  const save = (next: SavedProgress) => {
    setProgress(next);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Keep the current session usable if storage is unavailable.
    }
  };

  const course = courses.find(item => item.id === courseId) ?? courses[0];
  const lesson = course.lessons[lessonIndex];
  const lessonKey = `${course.id}-${lessonIndex}`;
  const isCompleted = progress.completed.includes(lessonKey);
  const isExerciseDone = progress.exerciseDone.includes(lessonKey);
  const quizSubmitted = Boolean(submitted[lessonKey]) || progress.scores[lessonKey] !== undefined;
  const selectedAnswer = answers[lessonKey];

  const totalLessons = courses.reduce((sum, item) => sum + item.lessons.length, 0);
  const completedTotal = progress.completed.length;
  const overallPercent = Math.round((completedTotal / totalLessons) * 100);

  const courseProgress = (id: string) => {
    const item = courses.find(courseItem => courseItem.id === id);
    if (!item) return 0;
    const completed = item.lessons.filter((_, index) => progress.completed.includes(`${id}-${index}`)).length;
    return Math.round((completed / item.lessons.length) * 100);
  };

  const courseCertificateReady = (item: Course) =>
    item.lessons.every((_, index) => {
      const key = `${item.id}-${index}`;
      return (
        progress.completed.includes(key) &&
        progress.exerciseDone.includes(key) &&
        progress.scores[key] === 1
      );
    });

  const issueCertificate = (item: Course) => {
    const name = learnerName.trim();

    if (!name || !courseCertificateReady(item)) return;

    const existingId = issuedCertificates[item.id];
    const certificateId =
      existingId ||
      `PF-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;

    const updated = {
      ...issuedCertificates,
      [item.id]: certificateId,
    };

    setIssuedCertificates(updated);
    localStorage.setItem("probeforge-learner-name", name);
    localStorage.setItem("probeforge-issued-certificates", JSON.stringify(updated));
    setActiveCertificate(item.id);
  };

  const activeCertificateCourse = courses.find(
    item => item.id === activeCertificate
  );

  const filteredCourses = useMemo(
    () => courses.filter(item =>
      `${item.title} ${item.description} ${item.lessons.map(lessonItem => lessonItem.title).join(" ")}`
        .toLowerCase().includes(search.toLowerCase())
    ),
    [search]
  );

  const selectCourse = (id: string) => {
    stopLessonAudio();
    setCourseId(id);
    setLessonIndex(0);
    setAnswers({});
    setSubmitted({});
  };

  const markComplete = () => {
    if (isCompleted) return;
    save({ ...progress, completed: [...progress.completed, lessonKey] });
  };

  const submitQuiz = () => {
    if (selectedAnswer === undefined) return;
    setSubmitted({ ...submitted, [lessonKey]: true });
    save({ ...progress, scores: { ...progress.scores, [lessonKey]: selectedAnswer === lesson.answer ? 1 : 0 } });
  };

  const markExercise = () => {
    if (!isExerciseDone) {
      save({ ...progress, exerciseDone: [...progress.exerciseDone, lessonKey] });
    }
  };

  const resetProgress = () => {
    if (!window.confirm("Reset all Learning Centre progress on this browser?")) return;
    save(emptyProgress);
    setAnswers({});
    setSubmitted({});
  };

  const changeLesson = (next: number) => {
    stopLessonAudio();
    setLessonIndex(Math.max(0, Math.min(next, course.lessons.length - 1)));
    setAnswers({});
  };

  useEffect(() => {
    setVoiceSupported(
      typeof window !== "undefined" &&
      "speechSynthesis" in window
    );

    return () => {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  function stopLessonAudio() {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setVoicePlaying(false);
    setVoicePaused(false);
  }

  function speakLesson() {
    if (!("speechSynthesis" in window)) return;

    window.speechSynthesis.cancel();

    const content = [
      lesson.title,
      lesson.introduction,
      ...lesson.sections.map(section =>
        `${section.heading}. ${section.body}`
      ),
      `Example. ${lesson.example}`,
      `Key takeaways. ${lesson.takeaways.join(". ")}`,
      `Practical exercise. ${lesson.exercise}`
    ].join(". ");

    const utterance = new SpeechSynthesisUtterance(content);
    utterance.rate = 0.95;
    utterance.pitch = 1;
    utterance.onstart = () => {
      setVoicePlaying(true);
      setVoicePaused(false);
    };
    utterance.onend = () => {
      setVoicePlaying(false);
      setVoicePaused(false);
    };
    utterance.onerror = () => {
      setVoicePlaying(false);
      setVoicePaused(false);
    };

    window.speechSynthesis.speak(utterance);
  }

  function pauseLessonAudio() {
    if (window.speechSynthesis.speaking) {
      window.speechSynthesis.pause();
      setVoicePaused(true);
    }
  }

  function resumeLessonAudio() {
    if (window.speechSynthesis.paused) {
      window.speechSynthesis.resume();
      setVoicePaused(false);
    }
  }

  return (
    <main className="mx-auto max-w-7xl space-y-7 pb-12">
      <style jsx global>{`
        @media print {
          @page { size: landscape; margin: 10mm; }
          body * { visibility: hidden !important; }
          #pf-certificate, #pf-certificate * { visibility: visible !important; }
          #pf-certificate {
            position: absolute !important;
            left: 0 !important;
            top: 0 !important;
            width: 100% !important;
            max-width: none !important;
            margin: 0 !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
        }
      `}</style>
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-blue-400">PROBEFORGE Academy</p>
          <h1 className="mt-2 text-3xl font-bold text-white">Learning Centre</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-400">
            Learn cybersecurity concepts, follow guided lessons, test your understanding and practise in authorised environments.
          </p>
        </div>
        <button onClick={resetProgress} className="rounded-lg border border-white/10 px-3 py-2 text-xs text-slate-400 hover:text-white">
          Reset progress
        </button>
      </header>

      <section className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-white/10 bg-[#10182A] p-5">
          <p className="text-xs text-slate-500">Overall completion</p>
          <p className="mt-2 text-3xl font-bold text-white">{overallPercent}%</p>
          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/10">
            <div className="h-full bg-blue-500" style={{ width: `${overallPercent}%` }} />
          </div>
        </div>
        <div className="rounded-2xl border border-white/10 bg-[#10182A] p-5">
          <p className="text-xs text-slate-500">Lessons completed</p>
          <p className="mt-2 text-3xl font-bold text-white">{completedTotal}<span className="text-base text-slate-500"> / {totalLessons}</span></p>
          <p className="mt-2 text-xs text-slate-500">Across all learning tracks</p>
        </div>
        <div className="rounded-2xl border border-white/10 bg-[#10182A] p-5">
          <p className="text-xs text-slate-500">Practical exercises</p>
          <p className="mt-2 text-3xl font-bold text-white">{progress.exerciseDone.length}<span className="text-base text-slate-500"> / {totalLessons}</span></p>
          <p className="mt-2 text-xs text-slate-500">Marked as completed</p>
        </div>
      </section>

      <section className="rounded-2xl border border-white/10 bg-[#10182A] p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-white">Certificate progress</h2>
            <p className="mt-1 text-xs text-slate-400">
              Requirements for {course.title}
            </p>
          </div>
          <span className="text-xs font-semibold text-blue-300">
            {course.lessons.filter((_, index) => progress.completed.includes(`${course.id}-${index}`)).length} / {course.lessons.length} lessons
          </span>
        </div>

        <div className="mt-5 grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-white/10 bg-[#0B1220] p-4">
            <p className="text-xs text-slate-400">Lessons completed</p>
            <p className="mt-2 text-2xl font-bold text-white">
              {course.lessons.filter((_, index) => progress.completed.includes(`${course.id}-${index}`)).length}/{course.lessons.length}
            </p>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#0B1220] p-4">
            <p className="text-xs text-slate-400">Quizzes passed</p>
            <p className="mt-2 text-2xl font-bold text-white">
              {course.lessons.filter((_, index) => progress.scores[`${course.id}-${index}`] === 1).length}/{course.lessons.length}
            </p>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#0B1220] p-4">
            <p className="text-xs text-slate-400">Exercises completed</p>
            <p className="mt-2 text-2xl font-bold text-white">
              {course.lessons.filter((_, index) => progress.exerciseDone.includes(`${course.id}-${index}`)).length}/{course.lessons.length}
            </p>
          </div>
        </div>

        <div className="mt-5 space-y-2">
          {course.lessons.map((item, index) => {
            const key = `${course.id}-${index}`;
            const lessonDone = progress.completed.includes(key);
            const quizDone = progress.scores[key] === 1;
            const exerciseDone = progress.exerciseDone.includes(key);

            return (
              <div key={key} className="rounded-lg border border-white/10 bg-[#0B1220] p-3">
                <p className="text-sm font-semibold text-slate-200">
                  {index + 1}. {item.title}
                </p>
                <div className="mt-2 flex flex-wrap gap-3 text-xs">
                  <span className={lessonDone ? "text-emerald-300" : "text-amber-300"}>
                    {lessonDone ? "✓ Lesson complete" : "○ Lesson incomplete"}
                  </span>
                  <span className={quizDone ? "text-emerald-300" : "text-amber-300"}>
                    {quizDone ? "✓ Quiz passed" : progress.scores[key] === 0 ? "○ Quiz failed — retry" : "○ Quiz not passed"}
                  </span>
                  <span className={exerciseDone ? "text-emerald-300" : "text-amber-300"}>
                    {exerciseDone ? "✓ Exercise complete" : "○ Exercise incomplete"}
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        {course.lessons.every((_, index) => {
          const key = `${course.id}-${index}`;
          return progress.completed.includes(key) &&
            progress.scores[key] === 1 &&
            progress.exerciseDone.includes(key);
        }) ? (
          <p className="mt-4 text-sm font-semibold text-emerald-300">
            All course requirements completed. Your certificate is ready, provided your learner name is entered.
          </p>
        ) : (
          <p className="mt-4 text-sm text-amber-300">
            Complete every lesson, pass every quiz and mark every practical exercise complete to unlock your certificate.
          </p>
        )}
      </section>

      <section>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-white">Learning paths</h2>
            <p className="mt-1 text-xs text-slate-500">Choose a course to open its lessons.</p>
          </div>
          <input value={search} onChange={event => setSearch(event.target.value)} placeholder="Search courses..." className="w-full rounded-lg border border-white/10 bg-[#10182A] px-3 py-2 text-sm text-white outline-none placeholder:text-slate-500 focus:border-blue-500 sm:w-64" />
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          {filteredCourses.map(item => {
            const active = item.id === courseId;
            return (
              <button key={item.id} onClick={() => selectCourse(item.id)} className={`rounded-2xl border p-5 text-left transition ${active ? "border-blue-500/60 bg-blue-500/[0.08]" : "border-white/10 bg-[#10182A] hover:border-white/20"}`}>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold tracking-widest text-blue-400">PATH {item.number}</span>
                  <span className="text-xs text-slate-500">{item.level}</span>
                </div>
                <h3 className="mt-4 text-lg font-bold text-white">{item.title}</h3>
                <p className="mt-2 min-h-12 text-xs leading-5 text-slate-400">{item.description}</p>
                <div className="mt-4 flex items-center justify-between text-xs">
                  <span className="text-slate-400">{item.lessons.length} lessons</span>
                  <span className="font-semibold text-blue-300">{courseProgress(item.id)}% complete</span>
                </div>
                <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/10">
                  <div className="h-full bg-blue-500" style={{ width: `${courseProgress(item.id)}%` }} />
                </div>
              </button>
            );
          })}
        </div>
        {filteredCourses.length === 0 && <p className="rounded-xl border border-white/10 p-5 text-sm text-slate-400">No courses match your search.</p>}
      </section>

      <section className="overflow-hidden rounded-2xl border border-white/10 bg-[#10182A]">
        <div className="border-b border-white/10 p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-widest text-blue-400">Now learning · {course.number}</p>
              <h2 className="mt-2 text-xl font-bold text-white">{course.title}</h2>
            </div>
            <span className="rounded-full border border-white/10 px-3 py-1 text-xs text-slate-400">
              Lesson {lessonIndex + 1} of {course.lessons.length}
            </span>
          </div>
          <div className="mt-5 flex gap-1.5">
            {course.lessons.map((item, index) => (
              <button key={item.title} onClick={() => changeLesson(index)} aria-label={`Open lesson ${index + 1}`} className={`h-1.5 flex-1 rounded-full ${index === lessonIndex ? "bg-blue-400" : progress.completed.includes(`${course.id}-${index}`) ? "bg-emerald-500" : "bg-white/10"}`} />
            ))}
          </div>
        </div>

        <div className="grid lg:grid-cols-[250px_minmax(0,1fr)]">
          <aside className="border-b border-white/10 p-4 lg:border-b-0 lg:border-r">
            <p className="px-2 pb-3 text-[10px] font-bold uppercase tracking-widest text-slate-500">Course contents</p>
            <nav className="space-y-1">
              {course.lessons.map((item, index) => {
                const active = index === lessonIndex;
                const done = progress.completed.includes(`${course.id}-${index}`);
                return (
                  <button key={item.title} onClick={() => changeLesson(index)} className={`flex w-full items-start gap-3 rounded-lg p-3 text-left transition ${active ? "bg-blue-500/10 text-white" : "text-slate-400 hover:bg-white/[0.04] hover:text-white"}`}>
                    <span className={`mt-0.5 text-xs font-bold ${done ? "text-emerald-400" : "text-slate-500"}`}>{done ? "✓" : String(index + 1).padStart(2, "0")}</span>
                    <span className="text-xs leading-5">{item.title}</span>
                  </button>
                );
              })}
            </nav>
          </aside>

          <article className="min-w-0 p-5 sm:p-7 lg:p-8">
            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
              <span>{lesson.duration}</span>
              <span>·</span>
              <span>{isCompleted ? "Completed" : "In progress"}</span>
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-2 rounded-xl border border-white/10 bg-[#0B1220] p-3">
              <span className="mr-2 text-xs font-semibold text-slate-300">Lesson audio</span>
              <button
                onClick={speakLesson}
                disabled={!voiceSupported}
                className="rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-40"
              >
                Listen
              </button>
              <button
                onClick={pauseLessonAudio}
                disabled={!voicePlaying || voicePaused}
                className="rounded-lg border border-white/10 px-3 py-2 text-xs text-slate-300 disabled:opacity-40"
              >
                Pause
              </button>
              <button
                onClick={resumeLessonAudio}
                disabled={!voicePaused}
                className="rounded-lg border border-white/10 px-3 py-2 text-xs text-slate-300 disabled:opacity-40"
              >
                Resume
              </button>
              <button
                onClick={stopLessonAudio}
                disabled={!voicePlaying && !voicePaused}
                className="rounded-lg border border-white/10 px-3 py-2 text-xs text-slate-300 disabled:opacity-40"
              >
                Stop
              </button>
              {!voiceSupported && (
                <span className="text-xs text-amber-300">Audio is not supported by this browser.</span>
              )}
            </div>

            <h2 className="mt-3 text-2xl font-bold text-white">{lesson.title}</h2>
            <p className="mt-4 text-sm leading-7 text-slate-300">{lesson.introduction}</p>

            <div className="mt-7 space-y-6">
              {lesson.sections.map((section, index) => (
                <section key={section.heading}>
                  <h3 className="text-base font-semibold text-white">{index + 1}. {section.heading}</h3>
                  <p className="mt-2 text-sm leading-7 text-slate-400">{section.body}</p>
                </section>
              ))}
            </div>

            <section className="mt-7">
              <h3 className="text-sm font-semibold text-white">Example</h3>
              <pre className="mt-3 overflow-x-auto whitespace-pre-wrap rounded-xl border border-white/10 bg-[#080D1B] p-4 text-xs leading-6 text-blue-200">{lesson.example}</pre>
            </section>

            <section className="mt-7 rounded-xl border border-blue-500/20 bg-blue-500/[0.05] p-5">
              <h3 className="text-sm font-semibold text-white">Key takeaways</h3>
              <ul className="mt-3 space-y-2">
                {lesson.takeaways.map(item => <li key={item} className="flex gap-2 text-sm leading-6 text-slate-300"><span className="text-blue-400">✓</span>{item}</li>)}
              </ul>
            </section>

            <section className="mt-8 border-t border-white/10 pt-7">
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-lg font-bold text-white">Knowledge check</h3>
                <span className="text-xs text-slate-500">1 question</span>
              </div>
              <p className="mt-4 text-sm text-slate-300">{lesson.question}</p>
              <div className="mt-4 space-y-2">
                {lesson.options.map((option, index) => {
                  const chosen = selectedAnswer === index;
                  const correct = index === lesson.answer;
                  const showResult = quizSubmitted;
                  return (
                    <button key={option} disabled={quizSubmitted} onClick={() => setAnswers({ ...answers, [lessonKey]: index })} className={`flex w-full items-center gap-3 rounded-xl border p-3 text-left text-sm transition ${showResult && correct ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-200" : showResult && chosen ? "border-red-500/40 bg-red-500/10 text-red-200" : chosen ? "border-blue-500/50 bg-blue-500/10 text-white" : "border-white/10 text-slate-300 hover:border-white/20"}`}>
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-current text-xs">{String.fromCharCode(65 + index)}</span>
                      {option}
                      {showResult && correct && <span className="ml-auto">✓</span>}
                    </button>
                  );
                })}
              </div>
              {!quizSubmitted ? (
                <button disabled={selectedAnswer === undefined} onClick={submitQuiz} className="mt-4 rounded-lg bg-blue-600 px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-40">Check answer</button>
              ) : (
                <div className="mt-4 rounded-xl border border-white/10 bg-white/[0.03] p-4">
                  <p className={`text-sm font-semibold ${progress.scores[lessonKey] === 1 ? "text-emerald-300" : "text-amber-300"}`}>
                    {progress.scores[lessonKey] === 1 ? "Correct answer!" : "Not quite. Review the explanation."}
                  </p>
                  <p className="mt-2 text-sm leading-6 text-slate-400">{lesson.explanation}</p>
                  <button
                    onClick={() => {
                      const nextScores = { ...progress.scores };
                      delete nextScores[lessonKey];
                      save({ ...progress, scores: nextScores });
                      setSubmitted({ ...submitted, [lessonKey]: false });
                      const nextAnswers = { ...answers };
                      delete nextAnswers[lessonKey];
                      setAnswers(nextAnswers);
                    }}
                    className="mt-3 text-xs text-blue-300 hover:text-blue-200"
                  >
                    Try again
                  </button>
                </div>
              )}
            </section>

            <section className="mt-8 border-t border-white/10 pt-7">
              <h3 className="text-lg font-bold text-white">Practical exercise</h3>
              <p className="mt-3 text-sm leading-7 text-slate-400">{lesson.exercise}</p>
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#0B1220] p-4">
                <p className="text-xs text-slate-400">{isExerciseDone ? "Exercise marked complete." : "Complete the exercise in your notes or authorised lab."}</p>
                <button onClick={markExercise} disabled={isExerciseDone} className="rounded-lg border border-white/10 px-4 py-2 text-xs font-semibold text-slate-200 hover:border-blue-500/50 disabled:text-emerald-300">
                  {isExerciseDone ? "Exercise completed ✓" : "Mark exercise complete"}
                </button>
              </div>
            </section>

            <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-6">
              <button disabled={lessonIndex === 0} onClick={() => changeLesson(lessonIndex - 1)} className="rounded-lg border border-white/10 px-4 py-2.5 text-xs font-semibold text-slate-300 hover:text-white disabled:opacity-30">← Previous lesson</button>
              <button onClick={markComplete} disabled={isCompleted} className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs font-semibold text-emerald-300 disabled:opacity-60">
                {isCompleted ? "Lesson completed ✓" : "Mark lesson complete"}
              </button>
              <button disabled={lessonIndex === course.lessons.length - 1} onClick={() => changeLesson(lessonIndex + 1)} className="rounded-lg bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-30">Next lesson →</button>
            </div>
          </article>
        </div>
      </section>

      <section className="space-y-5 rounded-2xl border border-white/10 bg-[#10182A] p-5 sm:p-7">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-amber-400">PROBEFORGE Academy</p>
          <h2 className="mt-2 text-xl font-bold text-white">My Certificates</h2>
          <p className="mt-2 text-sm leading-6 text-slate-400">
            Complete every lesson, pass every knowledge check and finish every practical exercise to unlock a course certificate.
          </p>
        </div>

        <div className="max-w-xl space-y-2">
          <label htmlFor="certificate-learner-name" className="text-xs font-medium text-slate-300">
            Full name to appear on your certificate
          </label>
          <input
            id="certificate-learner-name"
            value={learnerName}
            onChange={event => {
              setLearnerName(event.target.value);
              localStorage.setItem("probeforge-learner-name", event.target.value.trim());
            }}
            onBlur={() => {
              localStorage.setItem("probeforge-learner-name", learnerName.trim());
            }}
            placeholder="Enter your full name"
            className="w-full rounded-xl border border-white/10 bg-[#080D1B] px-4 py-3 text-sm text-white outline-none placeholder:text-slate-500 focus:border-blue-500"
          />
          <p className="text-xs text-slate-500">
            This first version stores your name in this browser. It is not yet linked to an account profile.
          </p>
        </div>

        <div className="grid gap-3 md:grid-cols-3">
          {courses.map(item => {
            const ready = courseCertificateReady(item);
            const certificateId = issuedCertificates[item.id];

            return (
              <div key={item.id} className="rounded-xl border border-white/10 bg-[#080D1B] p-4">
                <p className="text-xs font-semibold text-blue-400">COURSE CERTIFICATE</p>
                <h3 className="mt-3 font-semibold text-white">{item.title}</h3>
                <p className="mt-2 text-xs text-slate-400">
                  {certificateId
                    ? "Certificate generated"
                    : ready
                      ? "All completion requirements met"
                      : `${courseProgress(item.id)}% of lessons completed`}
                </p>

                {certificateId ? (
                  <button
                    onClick={() => setActiveCertificate(item.id)}
                    className="mt-4 w-full rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2.5 text-xs font-semibold text-emerald-300"
                  >
                    View certificate
                  </button>
                ) : (
                  <button
                    disabled={!ready || !learnerName.trim()}
                    onClick={() => issueCertificate(item)}
                    className="mt-4 w-full rounded-lg bg-blue-600 px-3 py-2.5 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {ready ? "Generate certificate" : "Complete course first"}
                  </button>
                )}
              </div>
            );
          })}
        </div>

        {activeCertificateCourse && issuedCertificates[activeCertificateCourse.id] && (
          <div className="space-y-4">
            <div
              id="pf-certificate"
              className="mx-auto max-w-4xl border-[5px] border-double border-amber-500/70 bg-[#F8F5EC] p-2 text-center text-slate-900"
            >
              <div className="border border-amber-700/50 px-5 py-10 sm:px-12 sm:py-14">
                <p className="text-xs font-bold tracking-[0.35em] text-slate-600">
                  PROBEFORGE ACADEMY
                </p>
                <div className="mx-auto my-6 h-px max-w-48 bg-amber-700/60" />
                <p className="text-sm uppercase tracking-[0.25em] text-slate-600">
                  Certificate of Completion
                </p>
                <h2 className="mt-8 text-3xl font-serif font-bold tracking-wide sm:text-5xl">
                  {learnerName.trim()}
                </h2>
                <p className="mt-5 text-sm text-slate-600">
                  has successfully completed the learning requirements for
                </p>
                <h3 className="mt-4 text-2xl font-bold text-slate-800 sm:text-3xl">
                  {activeCertificateCourse.title}
                </h3>
                <p className="mt-5 text-sm text-slate-600">
                  Issued by PROBEFORGE Academy
                </p>
                <div className="mx-auto mt-8 h-px max-w-48 bg-amber-700/60" />
                <div className="mt-6 flex flex-wrap justify-between gap-4 text-left text-xs text-slate-600">
                  <div>
                    <p className="font-semibold">CERTIFICATE ID</p>
                    <p className="mt-1">{issuedCertificates[activeCertificateCourse.id]}</p>
                  </div>
                  <div className="text-right">
                    <p className="font-semibold">DATE ISSUED</p>
                    <p className="mt-1">{new Date().toLocaleDateString()}</p>
                  </div>
                </div>
                <p className="mt-8 text-[10px] leading-5 text-slate-500">
                  PROBEFORGE-issued educational certificate of course completion.
                  This is not an accredited professional qualification or licence.
                  This browser-generated certificate is not independently verified.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap justify-center gap-3">
              <button
                onClick={() => window.print()}
                className="rounded-lg bg-blue-600 px-5 py-3 text-xs font-semibold text-white hover:bg-blue-500"
              >
                Print / Save as PDF
              </button>
              <button
                onClick={() => setActiveCertificate(null)}
                className="rounded-lg border border-white/10 px-5 py-3 text-xs font-semibold text-slate-300"
              >
                Close certificate
              </button>
            </div>
          </div>
        )}
      </section>
      <p className="text-center text-xs text-slate-500">
        Learning progress is stored in this browser. Practical activities are educational and must only be performed in authorised environments.
      </p>
    </main>
  );
}