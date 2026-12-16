"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";

type Difficulty = "Beginner" | "Intermediate" | "Advanced" | "Professional";
type ChallengeStatus = "Available" | "In Progress" | "Completed";
type MainTab = "Challenges" | "Leaderboard";

type Challenge = {
  id: string;
  title: string;
  category: string;
  difficulty: Difficulty;
  points: number;
  minutes: number;
  batch: number;
  description: string;
  scenario: string;
  objectives: string[];
  hints: string[];
  flag: string;
  image: string;
};

const categories = [
  "All Categories",
  "Web Security",
  "Linux",
  "Cryptography",
  "Forensics",
  "Networking",
  "AI Security",
];

const difficulties: Difficulty[] = [
  "Beginner",
  "Intermediate",
  "Advanced",
  "Professional",
];

const challenges: Challenge[] = [
  // BATCH 1 — BEGINNER: 4 CHALLENGES
  {
    id: "web-01",
    title: "The Missing Header",
    category: "Web Security",
    difficulty: "Beginner",
    points: 100,
    minutes: 45,
    batch: 1,
    description: "Identify the missing HTTP response header used to control whether a page can be embedded in a frame.",
    scenario: "A fictional training website has basic response headers, but one important browser protection is missing.",
    objectives: ["Understand HTTP response headers", "Review the supplied training response", "Identify the missing clickjacking protection", "Submit the correct flag"],
    hints: ["Think about how a website controls whether another website can embed its pages.", "The header name contains the word Frame.", "The expected answer starts with X- and ends with Options."],
    flag: "PF{X_FRAME_OPTIONS}",
    image: "https://images.unsplash.com/photo-1550751827-4bd374c3f58b?w=1000",
  },
  {
    id: "linux-01",
    title: "Know Your Directory",
    category: "Linux",
    difficulty: "Beginner",
    points: 100,
    minutes: 30,
    batch: 1,
    description: "Identify the Linux command that displays your current working directory.",
    scenario: "You have opened a simulated Linux terminal. Before navigating its directory structure, you need to establish where you are.",
    objectives: ["Understand the working directory", "Identify the appropriate Linux command", "Submit the command as a flag"],
    hints: ["The command is commonly used before navigating directories.", "Its name is an abbreviation.", "It means print working directory."],
    flag: "PF{PWD}",
    image: "https://images.unsplash.com/photo-1510511459019-5dda7724fd87?w=1000",
  },
  {
    id: "crypto-01",
    title: "The Encoded Message",
    category: "Cryptography",
    difficulty: "Beginner",
    points: 100,
    minutes: 35,
    batch: 2,
    description: "Recognise a common encoding format used to represent text.",
    scenario: "A training note contains the encoded string UHJvYmVGb3JnZQ==. Identify the format used to represent the message.",
    objectives: ["Recognise common text encodings", "Understand encoding versus encryption", "Identify the format"],
    hints: ["It commonly uses letters, numbers and equals signs.", "It represents binary data using printable characters.", "The format name contains the number 64."],
    flag: "PF{BASE64}",
    image: "https://images.unsplash.com/photo-1515879218367-8466d910aaa4?w=1000",
  },
  {
    id: "forensics-01",
    title: "Metadata Trail",
    category: "Forensics",
    difficulty: "Beginner",
    points: 100,
    minutes: 40,
    batch: 2,
    description: "Identify information that reveals details about a digital file beyond its visible contents.",
    scenario: "An investigator receives a sample image in a controlled training exercise. The visible picture tells only part of the story.",
    objectives: ["Understand digital file metadata", "Distinguish file contents from file properties", "Identify the forensic concept"],
    hints: ["It can contain information about when a file was created.", "It is often described as data about data.", "The answer is a single word."],
    flag: "PF{METADATA}",
    image: "https://images.unsplash.com/photo-1516321318423-f06f85e504b3?w=1000",
  },

  // BATCH 1 — INTERMEDIATE: 2 CHALLENGES
  {
    id: "web-02",
    title: "Safe Session",
    category: "Web Security",
    difficulty: "Intermediate",
    points: 200,
    minutes: 50,
    batch: 1,
    description: "Identify the cookie attribute that prevents browser JavaScript from reading a session cookie.",
    scenario: "A fictional application uses session cookies. The development team wants to reduce exposure of session values to client-side scripts.",
    objectives: ["Understand session cookies", "Recognise important cookie attributes", "Identify the JavaScript access protection"],
    hints: ["It is commonly used alongside Secure and SameSite.", "Its name contains the word Only.", "The attribute begins with Http."],
    flag: "PF{HTTPONLY}",
    image: "https://images.unsplash.com/photo-1519389950473-47ba0277781c?w=1000",
  },
  {
    id: "linux-02",
    title: "Permission Check",
    category: "Linux",
    difficulty: "Intermediate",
    points: 200,
    minutes: 50,
    batch: 1,
    description: "Recognise the Linux command used to display detailed file permissions and ownership information.",
    scenario: "A training directory contains files with different permissions. You need to identify the command and option used for a long directory listing.",
    objectives: ["Understand Linux file permissions", "Recognise detailed directory listings", "Identify the appropriate command"],
    hints: ["It is a familiar directory-listing command with an option.", "The option requests a long listing format.", "The expected flag contains LS and L."],
    flag: "PF{LS_L}",
    image: "https://images.unsplash.com/photo-1461749280684-dccba630e2f6?w=1000",
  },

  // BATCH 1 — ADVANCED: 2 CHALLENGES
  {
    id: "web-03",
    title: "Content Policy",
    category: "Web Security",
    difficulty: "Advanced",
    points: 350,
    minutes: 60,
    batch: 1,
    description: "Identify the HTTP response header used to define trusted sources for browser-loaded content.",
    scenario: "A fictional application wants to reduce the risk of unauthorised scripts and other resources being loaded by the browser.",
    objectives: ["Understand browser content restrictions", "Recognise security response headers", "Identify the policy header"],
    hints: ["It is commonly abbreviated to CSP.", "The full name contains Content and Policy.", "The answer is a response header name."],
    flag: "PF{CONTENT_SECURITY_POLICY}",
    image: "https://images.unsplash.com/photo-1563013544-824ae1b704d3?w=1000",
  },
  {
    id: "ai-01",
    title: "Prompt Boundary",
    category: "AI Security",
    difficulty: "Advanced",
    points: 350,
    minutes: 65,
    batch: 1,
    description: "Identify the design concept that separates trusted instructions from untrusted user-provided content in AI applications.",
    scenario: "A fictional AI assistant processes user documents. The engineering team needs a design principle that prevents user content from being treated as trusted instructions.",
    objectives: ["Understand instruction and data boundaries", "Recognise prompt injection risks", "Identify the relevant design concept"],
    hints: ["The concept concerns separating instructions from data.", "It is a boundary enforced by application design.", "The answer contains the word Isolation."],
    flag: "PF{INSTRUCTION_ISOLATION}",
    image: "https://images.unsplash.com/photo-1677442136019-21780ecad995?w=1000",
  },

  // BATCH 1 — PROFESSIONAL: 2 CHALLENGES
  {
    id: "forensics-02",
    title: "Evidence Integrity",
    category: "Forensics",
    difficulty: "Professional",
    points: 500,
    minutes: 75,
    batch: 1,
    description: "Identify the process used to demonstrate that digital evidence has not changed between collection and examination.",
    scenario: "A training investigation requires evidence integrity checks. The examiner compares a recorded file digest with a later digest.",
    objectives: ["Understand digital evidence integrity", "Explain the role of cryptographic digests", "Identify the verification process"],
    hints: ["It involves calculating a digest before and after handling.", "The process helps demonstrate that evidence remains unchanged.", "The expected concept is integrity verification."],
    flag: "PF{INTEGRITY_VERIFICATION}",
    image: "https://images.unsplash.com/photo-1451187580459-43490279c0fa?w=1000",
  },
  {
    id: "network-02",
    title: "Layered Communication",
    category: "Networking",
    difficulty: "Professional",
    points: 500,
    minutes: 80,
    batch: 1,
    description: "Identify the OSI layer responsible for end-to-end delivery, segmentation and reassembly.",
    scenario: "A networking assessment asks you to map a communication responsibility to the correct OSI layer.",
    objectives: ["Understand the OSI model", "Recognise transport responsibilities", "Identify the correct layer"],
    hints: ["It sits above the Network layer.", "TCP and UDP operate at this layer.", "It is layer four."],
    flag: "PF{TRANSPORT_LAYER}",
    image: "https://images.unsplash.com/photo-1518770660439-4636190af475?w=1000",
  },

  // BATCH 2 — UNLOCKED ON THE SCHEDULED REFRESH
  {
    id: "web-04",
    title: "The Redirect Review",
    category: "Web Security",
    difficulty: "Beginner",
    points: 120,
    minutes: 35,
    batch: 4,
    description: "Identify the HTTP response status code commonly associated with a permanent redirect.",
    scenario: "A training application has moved a page permanently. You are reviewing the response code used to communicate the change.",
    objectives: ["Understand HTTP status codes", "Distinguish permanent and temporary redirects", "Identify the permanent redirect code"],
    hints: ["It belongs to the 3xx response family.", "It is commonly used for a permanent redirect.", "The code is three digits and begins with 3."],
    flag: "PF{301}",
    image: "https://images.unsplash.com/photo-1558494949-ef010cbdcc31?w=1000",
  },
  {
    id: "crypto-03",
    title: "The Digest Choice",
    category: "Cryptography",
    difficulty: "Intermediate",
    points: 220,
    minutes: 50,
    batch: 2,
    description: "Identify the SHA-2 hash function that produces a 256-bit digest.",
    scenario: "A fictional application needs a cryptographic digest for an integrity exercise. You must select the algorithm based on its output size.",
    objectives: ["Understand hash output sizes", "Recognise SHA-2 family names", "Identify the 256-bit option"],
    hints: ["It belongs to the SHA-2 family.", "Its name includes its output size.", "The answer contains SHA and 256."],
    flag: "PF{SHA256}",
    image: "https://images.unsplash.com/photo-1635070041078-e363dbe005cb?w=1000",
  },
  {
    id: "linux-04",
    title: "Process Observer",
    category: "Linux",
    difficulty: "Advanced",
    points: 375,
    minutes: 60,
    batch: 3,
    description: "Identify the standard Linux utility that displays a dynamic view of running processes.",
    scenario: "A simulated Linux system is experiencing high resource usage. You need to identify a tool used to observe processes and resource consumption.",
    objectives: ["Understand Linux processes", "Recognise process monitoring utilities", "Identify the expected command"],
    hints: ["It provides a continuously updating display.", "It is commonly used to observe CPU and memory usage.", "The command has three letters."],
    flag: "PF{TOP}",
    image: "https://images.unsplash.com/photo-1531297484001-80022131f5a1?w=1000",
  },
  {
    id: "ai-02",
    title: "Model Data Boundary",
    category: "AI Security",
    difficulty: "Professional",
    points: 550,
    minutes: 85,
    batch: 3,
    description: "Identify the security practice of preventing sensitive training or user data from being exposed through an AI system's outputs.",
    scenario: "A fictional AI product team is reviewing its privacy controls. The team needs to reduce the risk of sensitive information appearing in generated responses.",
    objectives: ["Understand AI data exposure risks", "Recognise privacy controls in AI systems", "Identify the relevant protection practice"],
    hints: ["Think about limiting access to sensitive information.", "The practice is closely related to privacy protection.", "The expected answer is data minimisation."],
    flag: "PF{DATA_MINIMISATION}",
    image: "https://images.unsplash.com/photo-1676299081847-824916de030a?w=1000",
  },
  {
    id: "network-01",
    title: "Addressing the Network",
    category: "Networking",
    difficulty: "Beginner",
    points: 100,
    minutes: 35,
    batch: 3,
    description: "Identify the protocol that automatically assigns IP configuration to devices on a network.",
    scenario: "A simulated campus network needs to assign addresses to newly connected devices without manual configuration.",
    objectives: ["Understand basic network addressing", "Recognise automatic IP configuration", "Identify the responsible protocol"],
    hints: ["It reduces the need to configure every device manually.", "It can assign an IP address, gateway and DNS settings.", "Its abbreviation has four letters."],
    flag: "PF{DHCP}",
    image: "https://images.unsplash.com/photo-1558494949-ef010cbdcc31?w=1000",
  },
  {
    id: "ai-03",
    title: "The AI Input Boundary",
    category: "AI Security",
    difficulty: "Beginner",
    points: 100,
    minutes: 35,
    batch: 3,
    description: "Identify the term for information supplied by a user to an AI application.",
    scenario: "A training assistant receives questions from students. The team is documenting the different parts of an AI interaction.",
    objectives: ["Understand basic AI application terminology", "Distinguish user input from model output", "Identify the correct term"],
    hints: ["It is provided before the model generates its response.", "It may be a question or instruction.", "The answer is a single word."],
    flag: "PF{PROMPT}",
    image: "https://images.unsplash.com/photo-1677442136019-21780ecad995?w=1000",
  },
  {
    id: "forensics-03",
    title: "The Timeline Review",
    category: "Forensics",
    difficulty: "Intermediate",
    points: 220,
    minutes: 50,
    batch: 2,
    description: "Identify the forensic technique used to arrange digital events in chronological order.",
    scenario: "A fictional incident response team has collected event records from a training workstation. The examiner needs to reconstruct the order of events.",
    objectives: ["Understand event chronology", "Recognise timeline analysis", "Explain how timestamps support investigations"],
    hints: ["It helps reconstruct what happened and when.", "It uses timestamps from available records.", "The technique is commonly called timeline analysis."],
    flag: "PF{TIMELINE_ANALYSIS}",
    image: "https://images.unsplash.com/photo-1451187580459-43490279c0fa?w=1000",
  },
  {
    id: "network-03",
    title: "Name Resolution",
    category: "Networking",
    difficulty: "Intermediate",
    points: 220,
    minutes: 50,
    batch: 3,
    description: "Identify the protocol that translates human-readable domain names into IP addresses.",
    scenario: "A simulated application can reach a server by IP address but cannot resolve its domain name. You are reviewing the network service responsible.",
    objectives: ["Understand domain name resolution", "Distinguish names from IP addresses", "Identify the relevant protocol"],
    hints: ["It is part of everyday web browsing.", "It helps a device find the address associated with a domain.", "Its abbreviation has three letters."],
    flag: "PF{DNS}",
    image: "https://images.unsplash.com/photo-1518770660439-4636190af475?w=1000",
  },
  {
    id: "ai-04",
    title: "Output Validation",
    category: "AI Security",
    difficulty: "Intermediate",
    points: 220,
    minutes: 50,
    batch: 3,
    description: "Identify the security control that checks AI-generated content before an application uses or displays it.",
    scenario: "A fictional AI service produces structured responses that are consumed by another application component. The engineering team wants to reject responses that do not meet expected rules.",
    objectives: ["Understand AI output risks", "Recognise validation controls", "Explain why generated output should not be blindly trusted"],
    hints: ["The control checks whether data meets expected rules.", "It can check format, type and allowed values.", "The answer is output validation."],
    flag: "PF{OUTPUT_VALIDATION}",
    image: "https://images.unsplash.com/photo-1676299081847-824916de030a?w=1000",
  },
  {
    id: "crypto-04",
    title: "The Collision Question",
    category: "Cryptography",
    difficulty: "Advanced",
    points: 375,
    minutes: 60,
    batch: 2,
    description: "Identify the cryptographic condition in which two different inputs produce the same hash digest.",
    scenario: "A security review examines the reliability of a hash function. The reviewer is asked to name the condition where distinct input values share an identical digest.",
    objectives: ["Understand hash function properties", "Recognise collision risks", "Explain why collision resistance matters"],
    hints: ["The inputs are different but the resulting digests match.", "It is a known property considered when evaluating hash functions.", "The concept is called a hash collision."],
    flag: "PF{HASH_COLLISION}",
    image: "https://images.unsplash.com/photo-1635070041078-e363dbe005cb?w=1000",
  },
  {
    id: "forensics-04",
    title: "Chain of Custody",
    category: "Forensics",
    difficulty: "Advanced",
    points: 375,
    minutes: 65,
    batch: 3,
    description: "Identify the documented record of who handled digital evidence and when each transfer occurred.",
    scenario: "A training investigation is being prepared for independent review. The examiner must demonstrate how evidence was controlled from collection through examination.",
    objectives: ["Understand evidence handling", "Recognise accountability records", "Explain the importance of documented transfers"],
    hints: ["It records each person who handled an item of evidence.", "It includes dates, times and transfer details.", "The term contains the words Chain and Custody."],
    flag: "PF{CHAIN_OF_CUSTODY}",
    image: "https://images.unsplash.com/photo-1516321318423-f06f85e504b3?w=1000",
  },
  {
    id: "network-04",
    title: "The Segmentation Review",
    category: "Networking",
    difficulty: "Advanced",
    points: 375,
    minutes: 65,
    batch: 2,
    description: "Identify the network design approach that separates a larger network into smaller isolated logical sections.",
    scenario: "A fictional organisation wants to separate its guest, staff and administration systems to reduce unnecessary communication between them.",
    objectives: ["Understand network segmentation", "Recognise logical separation", "Explain how segmentation limits exposure"],
    hints: ["It divides a network into smaller sections.", "VLANs are commonly used to implement it.", "The expected term is network segmentation."],
    flag: "PF{NETWORK_SEGMENTATION}",
    image: "https://images.unsplash.com/photo-1558494949-ef010cbdcc31?w=1000",
  },
  {
    id: "web-05",
    title: "The Secure Cookie Audit",
    category: "Web Security",
    difficulty: "Professional",
    points: 550,
    minutes: 85,
    batch: 2,
    description: "Evaluate a fictional session-cookie configuration and identify the missing protection that restricts cookie transmission to secure connections.",
    scenario: "A controlled code-review exercise presents a session cookie configured with HttpOnly and SameSite but without the attribute that restricts transmission to secure connections. Identify the missing attribute.",
    objectives: ["Review cookie security configuration", "Understand transport protection", "Explain the purpose of the Secure attribute"],
    hints: ["It is a cookie attribute, not an HTTP response header.", "It works with HTTPS connections.", "Its name is a single security-related word."],
    flag: "PF{SECURE}",
    image: "https://images.unsplash.com/photo-1563013544-824ae1b704d3?w=1000",
  },
  {
    id: "linux-05",
    title: "The Audit Trail",
    category: "Linux",
    difficulty: "Professional",
    points: 550,
    minutes: 85,
    batch: 2,
    description: "Identify the Linux security facility used to record and review security-relevant system events under a configured audit policy.",
    scenario: "A fictional organisation needs accountable records of selected system activities. The review asks which Linux auditing framework can collect and search configured audit events.",
    objectives: ["Understand system auditing", "Recognise security event records", "Explain the role of audit rules and logs"],
    hints: ["It is a Linux auditing framework.", "Its userspace tools include auditctl and ausearch.", "The expected answer is a short name."],
    flag: "PF{AUDITD}",
    image: "https://images.unsplash.com/photo-1515879218367-8466d910aaa4?w=1000",
  },
  {
    id: "crypto-05",
    title: "The Key Management Review",
    category: "Cryptography",
    difficulty: "Professional",
    points: 550,
    minutes: 85,
    batch: 3,
    description: "Identify the security practice of controlling the creation, storage, rotation and retirement of cryptographic keys.",
    scenario: "A fictional service uses encryption but has no documented process for key lifecycle management. The security review asks for the name of the missing practice.",
    objectives: ["Understand cryptographic key lifecycles", "Recognise key handling responsibilities", "Explain why key management is essential"],
    hints: ["It covers more than choosing an encryption algorithm.", "It includes secure storage and rotation.", "The expected term contains Key Management."],
    flag: "PF{KEY_MANAGEMENT}",
    image: "https://images.unsplash.com/photo-1635070041078-e363dbe005cb?w=1000",
  },

  // BATCH 4 — NEW CHALLENGES
  {
    id: "web-06",
    title: "The Exposed Error Page",
    category: "Web Security",
    difficulty: "Beginner",
    points: 100,
    minutes: 35,
    batch: 4,
    description: "Identify why detailed application errors should not be displayed to ordinary visitors.",
    scenario: "A fictional training portal displays internal file paths and framework details when a page fails. The review asks for the security principle that should guide its production error handling.",
    objectives: ["Recognise information disclosure", "Distinguish user-facing errors from internal diagnostics", "Identify the appropriate security principle"],
    hints: ["Detailed diagnostics belong in controlled logs.", "Visitors should receive a generic error message.", "The answer is the principle of revealing only necessary information."],
    flag: "PF{ERROR_INFORMATION_DISCLOSURE}",
    image: "https://images.unsplash.com/photo-1555940928-3e5e8f4f2e1d?w=1000",
  },
  {
    id: "crypto-06",
    title: "The Integrity Check",
    category: "Cryptography",
    difficulty: "Intermediate",
    points: 200,
    minutes: 50,
    batch: 4,
    description: "Determine which cryptographic property allows a recipient to detect whether data has changed.",
    scenario: "A fictional records service compares a newly received document with a trusted reference digest. The exercise asks which security property this comparison helps verify.",
    objectives: ["Understand data integrity", "Distinguish integrity from confidentiality", "Explain the purpose of a cryptographic digest"],
    hints: ["The property concerns unauthorised changes.", "It does not hide the document contents.", "The answer is one of the core information security properties."],
    flag: "PF{INTEGRITY}",
    image: "https://images.unsplash.com/photo-1635070041078-e363dbe005cb?w=1000",
  },
  {
    id: "linux-06",
    title: "Permissions Under Review",
    category: "Linux",
    difficulty: "Intermediate",
    points: 200,
    minutes: 50,
    batch: 4,
    description: "Interpret a simulated Linux permission record and identify the permission that allows a file owner to modify a file.",
    scenario: "A training report shows a file with permissions represented as rw-r--r--. The reviewer asks which permission character represents the ability to modify the file.",
    objectives: ["Read symbolic Linux permissions", "Distinguish read, write and execute permissions", "Identify the write permission"],
    hints: ["The first three characters describe the owner.", "The permission is represented by a single letter.", "It is the second permission in the rwx sequence."],
    flag: "PF{W}",
    image: "https://images.unsplash.com/photo-1515879218367-8466d910aaa4?w=1000",
  },
  {
    id: "forensics-06",
    title: "Timeline Reconstruction",
    category: "Forensics",
    difficulty: "Advanced",
    points: 350,
    minutes: 70,
    batch: 4,
    description: "Explain the forensic method used to arrange recorded digital events into a chronological sequence.",
    scenario: "A fictional incident response team receives a collection of preserved event records from several systems. The records use different timestamps, and the team needs a unified sequence for analysis.",
    objectives: ["Understand chronological event analysis", "Recognise timestamp normalisation", "Identify the forensic method"],
    hints: ["The method helps reconstruct the order of events.", "It can combine records from multiple sources.", "The expected term contains the word timeline."],
    flag: "PF{TIMELINE_ANALYSIS}",
    image: "https://images.unsplash.com/photo-1509228468518-180dd4864904?w=1000",
  },
  {
    id: "ai-06",
    title: "The Untrusted Instruction",
    category: "AI Security",
    difficulty: "Advanced",
    points: 350,
    minutes: 70,
    batch: 4,
    description: "Identify the AI security risk in which untrusted content attempts to override an application's intended instructions.",
    scenario: "A fictional document assistant is designed to summarise uploaded reports. One report contains text that attempts to redirect the assistant away from its assigned task. The security reviewer asks for the name of this risk.",
    objectives: ["Understand instruction hierarchy", "Recognise untrusted input in AI workflows", "Identify the relevant AI security risk"],
    hints: ["The risk involves instructions embedded in supplied content.", "It can target an AI system's intended behaviour.", "The expected term contains the word injection."],
    flag: "PF{PROMPT_INJECTION}",
    image: "https://images.unsplash.com/photo-1677442136019-21780ecad995?w=1000",
  },
  {
    id: "network-06",
    title: "The Trust Boundary Review",
    category: "Networking",
    difficulty: "Professional",
    points: 550,
    minutes: 85,
    batch: 4,
    description: "Identify the architectural control that enforces defined communication rules between systems with different trust levels.",
    scenario: "A fictional organisation documents separate trust zones for public services, staff systems and sensitive records. The architecture review asks what type of control should mediate permitted communication between those zones.",
    objectives: ["Understand network trust boundaries", "Distinguish segmentation from traffic enforcement", "Identify the boundary enforcement control"],
    hints: ["The control evaluates traffic crossing zones.", "It applies explicitly defined communication rules.", "The expected answer is a common network security control."],
    flag: "PF{FIREWALL}",
    image: "https://images.unsplash.com/photo-1558494949-ef010cbdcc31?w=1000",
  },
  {
    id: "crypto-07",
    title: "The Digital Signature Review",
    category: "Cryptography",
    difficulty: "Professional",
    points: 550,
    minutes: 85,
    batch: 4,
    description: "Identify the cryptographic mechanism that can provide message integrity and evidence of origin when correctly implemented.",
    scenario: "A fictional document approval platform needs recipients to verify that an approved document has not changed and that it was signed using the expected private key. The review asks for the cryptographic mechanism.",
    objectives: ["Understand public-key cryptography", "Distinguish encryption from signing", "Explain signature verification"],
    hints: ["The mechanism uses a private key to create a signature.", "A corresponding public key verifies it.", "The expected term is a two-word cryptographic mechanism."],
    flag: "PF{DIGITAL_SIGNATURE}",
    image: "https://images.unsplash.com/photo-1635070041078-e363dbe005cb?w=1000",
  },
  {
    id: "web-07",
    title: "Header Policy Review",
    category: "Web Security",
    difficulty: "Beginner",
    points: 100,
    minutes: 35,
    batch: 5,
    description: "Review a fictional response policy and identify the browser directive that restricts permitted content sources.",
    scenario: "A training portal has a content policy but its source restriction is absent.",
    objectives: ["Analyse the supplied fictional evidence", "Identify the relevant security concept", "Explain the finding and its defensive significance"],
    hints: ["Focus on the security property described in the scenario.", "Consider the control or concept that addresses this issue.", "The expected answer is CONTENT SECURITY POLICY."],
    flag: "PF{CONTENT_SECURITY_POLICY}",
    image: "https://images.unsplash.com/photo-1515879218367-8466d910aaa4?w=1000",
  },
  {
    id: "linux-08",
    title: "File Integrity Baseline",
    category: "Linux",
    difficulty: "Beginner",
    points: 100,
    minutes: 35,
    batch: 5,
    description: "Identify the process of comparing file checksums against a trusted baseline.",
    scenario: "A lab report records checksums before and after a controlled change.",
    objectives: ["Analyse the supplied fictional evidence", "Identify the relevant security concept", "Explain the finding and its defensive significance"],
    hints: ["Focus on the security property described in the scenario.", "Consider the control or concept that addresses this issue.", "The expected answer is INTEGRITY MONITORING."],
    flag: "PF{INTEGRITY_MONITORING}",
    image: "https://images.unsplash.com/photo-1515879218367-8466d910aaa4?w=1000",
  },
  {
    id: "crypto-09",
    title: "Key Rotation",
    category: "Cryptography",
    difficulty: "Intermediate",
    points: 200,
    minutes: 50,
    batch: 5,
    description: "Identify the practice of periodically replacing cryptographic keys under a controlled policy.",
    scenario: "A training service has a documented key lifecycle.",
    objectives: ["Analyse the supplied fictional evidence", "Identify the relevant security concept", "Explain the finding and its defensive significance"],
    hints: ["Focus on the security property described in the scenario.", "Consider the control or concept that addresses this issue.", "The expected answer is KEY ROTATION."],
    flag: "PF{KEY_ROTATION}",
    image: "https://images.unsplash.com/photo-1515879218367-8466d910aaa4?w=1000",
  },
  {
    id: "forensics-10",
    title: "Memory Analysis",
    category: "Forensics",
    difficulty: "Intermediate",
    points: 200,
    minutes: 50,
    batch: 5,
    description: "Identify the forensic examination of a captured system memory image.",
    scenario: "A simulated incident includes a preserved RAM image for analysis.",
    objectives: ["Analyse the supplied fictional evidence", "Identify the relevant security concept", "Explain the finding and its defensive significance"],
    hints: ["Focus on the security property described in the scenario.", "Consider the control or concept that addresses this issue.", "The expected answer is MEMORY FORENSICS."],
    flag: "PF{MEMORY_FORENSICS}",
    image: "https://images.unsplash.com/photo-1515879218367-8466d910aaa4?w=1000",
  },
  {
    id: "network-11",
    title: "Monitoring Alert",
    category: "Networking",
    difficulty: "Advanced",
    points: 350,
    minutes: 70,
    batch: 5,
    description: "Identify the system that detects suspicious network activity and raises alerts for investigation.",
    scenario: "A fictional security team reviews alerts from passive network monitoring.",
    objectives: ["Analyse the supplied fictional evidence", "Identify the relevant security concept", "Explain the finding and its defensive significance"],
    hints: ["Focus on the security property described in the scenario.", "Consider the control or concept that addresses this issue.", "The expected answer is IDS."],
    flag: "PF{IDS}",
    image: "https://images.unsplash.com/photo-1515879218367-8466d910aaa4?w=1000",
  },
  {
    id: "ai-12",
    title: "Training Data Poisoning",
    category: "AI Security",
    difficulty: "Advanced",
    points: 350,
    minutes: 70,
    batch: 5,
    description: "Identify the risk of manipulating data used to train a machine learning model.",
    scenario: "A fictional dataset contains intentionally corrupted training examples.",
    objectives: ["Analyse the supplied fictional evidence", "Identify the relevant security concept", "Explain the finding and its defensive significance"],
    hints: ["Focus on the security property described in the scenario.", "Consider the control or concept that addresses this issue.", "The expected answer is DATA POISONING."],
    flag: "PF{DATA_POISONING}",
    image: "https://images.unsplash.com/photo-1515879218367-8466d910aaa4?w=1000",
  },
  {
    id: "web-13",
    title: "Cross-Origin Boundary",
    category: "Web Security",
    difficulty: "Professional",
    points: 550,
    minutes: 85,
    batch: 5,
    description: "Identify the browser policy that controls whether another origin can read selected responses.",
    scenario: "A fictional API must restrict cross-origin access to trusted origins.",
    objectives: ["Analyse the supplied fictional evidence", "Identify the relevant security concept", "Explain the finding and its defensive significance"],
    hints: ["Focus on the security property described in the scenario.", "Consider the control or concept that addresses this issue.", "The expected answer is CORS."],
    flag: "PF{CORS}",
    image: "https://images.unsplash.com/photo-1515879218367-8466d910aaa4?w=1000",
  },
  {
    id: "linux-14",
    title: "Log Rotation Policy",
    category: "Linux",
    difficulty: "Professional",
    points: 550,
    minutes: 85,
    batch: 5,
    description: "Identify the practice that archives and manages older log files to control storage use.",
    scenario: "A simulated server is filling its disk with historical logs.",
    objectives: ["Analyse the supplied fictional evidence", "Identify the relevant security concept", "Explain the finding and its defensive significance"],
    hints: ["Focus on the security property described in the scenario.", "Consider the control or concept that addresses this issue.", "The expected answer is LOG ROTATION."],
    flag: "PF{LOG_ROTATION}",
    image: "https://images.unsplash.com/photo-1515879218367-8466d910aaa4?w=1000",
  },
  {
    id: "crypto-15",
    title: "Salted Password Storage",
    category: "Cryptography",
    difficulty: "Beginner",
    points: 100,
    minutes: 35,
    batch: 6,
    description: "Identify the random value added before hashing a password to reduce precomputed lookup effectiveness.",
    scenario: "A fictional authentication database stores unique random values with password hashes.",
    objectives: ["Analyse the supplied fictional evidence", "Identify the relevant security concept", "Explain the finding and its defensive significance"],
    hints: ["Focus on the security property described in the scenario.", "Consider the control or concept that addresses this issue.", "The expected answer is SALT."],
    flag: "PF{SALT}",
    image: "https://images.unsplash.com/photo-1515879218367-8466d910aaa4?w=1000",
  },
  {
    id: "forensics-16",
    title: "Timestamp Normalisation",
    category: "Forensics",
    difficulty: "Beginner",
    points: 100,
    minutes: 35,
    batch: 6,
    description: "Identify the process of converting event timestamps to a consistent time standard for correlation.",
    scenario: "A case file combines records from systems in different time zones.",
    objectives: ["Analyse the supplied fictional evidence", "Identify the relevant security concept", "Explain the finding and its defensive significance"],
    hints: ["Focus on the security property described in the scenario.", "Consider the control or concept that addresses this issue.", "The expected answer is UTC NORMALISATION."],
    flag: "PF{UTC_NORMALISATION}",
    image: "https://images.unsplash.com/photo-1515879218367-8466d910aaa4?w=1000",
  },
  {
    id: "network-17",
    title: "Name Resolution - Set 6",
    category: "Networking",
    difficulty: "Intermediate",
    points: 200,
    minutes: 50,
    batch: 6,
    description: "Identify the service that translates domain names into IP addresses.",
    scenario: "A fictional client cannot resolve a training hostname.",
    objectives: ["Analyse the supplied fictional evidence", "Identify the relevant security concept", "Explain the finding and its defensive significance"],
    hints: ["Focus on the security property described in the scenario.", "Consider the control or concept that addresses this issue.", "The expected answer is DNS."],
    flag: "PF{DNS}",
    image: "https://images.unsplash.com/photo-1515879218367-8466d910aaa4?w=1000",
  },
  {
    id: "ai-18",
    title: "Model Extraction",
    category: "AI Security",
    difficulty: "Intermediate",
    points: 200,
    minutes: 50,
    batch: 6,
    description: "Identify the risk of reproducing a model by systematically querying its outputs.",
    scenario: "A fictional service exposes predictions through an API and faces intellectual property concerns.",
    objectives: ["Analyse the supplied fictional evidence", "Identify the relevant security concept", "Explain the finding and its defensive significance"],
    hints: ["Focus on the security property described in the scenario.", "Consider the control or concept that addresses this issue.", "The expected answer is MODEL EXTRACTION."],
    flag: "PF{MODEL_EXTRACTION}",
    image: "https://images.unsplash.com/photo-1515879218367-8466d910aaa4?w=1000",
  },
  {
    id: "web-19",
    title: "Input Validation Review",
    category: "Web Security",
    difficulty: "Advanced",
    points: 350,
    minutes: 70,
    batch: 6,
    description: "Identify the control that ensures supplied values match an expected format before processing.",
    scenario: "A booking form accepts unexpected values in a simulation.",
    objectives: ["Analyse the supplied fictional evidence", "Identify the relevant security concept", "Explain the finding and its defensive significance"],
    hints: ["Focus on the security property described in the scenario.", "Consider the control or concept that addresses this issue.", "The expected answer is INPUT VALIDATION."],
    flag: "PF{INPUT_VALIDATION}",
    image: "https://images.unsplash.com/photo-1515879218367-8466d910aaa4?w=1000",
  },
  {
    id: "linux-20",
    title: "Account Review",
    category: "Linux",
    difficulty: "Advanced",
    points: 350,
    minutes: 70,
    batch: 6,
    description: "Identify the file that stores local user account details on a typical Linux system.",
    scenario: "An offline training image contains a local account inventory.",
    objectives: ["Analyse the supplied fictional evidence", "Identify the relevant security concept", "Explain the finding and its defensive significance"],
    hints: ["Focus on the security property described in the scenario.", "Consider the control or concept that addresses this issue.", "The expected answer is PASSWD."],
    flag: "PF{PASSWD}",
    image: "https://images.unsplash.com/photo-1515879218367-8466d910aaa4?w=1000",
  },
  {
    id: "crypto-21",
    title: "Asymmetric Key Pair",
    category: "Cryptography",
    difficulty: "Professional",
    points: 550,
    minutes: 85,
    batch: 6,
    description: "Identify the public component of an asymmetric key pair that can be shared for verification or encryption.",
    scenario: "A training certificate publishes one key while protecting its counterpart.",
    objectives: ["Analyse the supplied fictional evidence", "Identify the relevant security concept", "Explain the finding and its defensive significance"],
    hints: ["Focus on the security property described in the scenario.", "Consider the control or concept that addresses this issue.", "The expected answer is PUBLIC KEY."],
    flag: "PF{PUBLIC_KEY}",
    image: "https://images.unsplash.com/photo-1515879218367-8466d910aaa4?w=1000",
  },
  {
    id: "forensics-22",
    title: "Evidence Chain",
    category: "Forensics",
    difficulty: "Professional",
    points: 550,
    minutes: 85,
    batch: 6,
    description: "Identify the documented record of who handled evidence and when.",
    scenario: "A fictional investigation requires proof that an evidence item remained accountable.",
    objectives: ["Analyse the supplied fictional evidence", "Identify the relevant security concept", "Explain the finding and its defensive significance"],
    hints: ["Focus on the security property described in the scenario.", "Consider the control or concept that addresses this issue.", "The expected answer is CHAIN OF CUSTODY."],
    flag: "PF{CHAIN_OF_CUSTODY}",
    image: "https://images.unsplash.com/photo-1515879218367-8466d910aaa4?w=1000",
  },
  {
    id: "network-23",
    title: "Address Assignment",
    category: "Networking",
    difficulty: "Beginner",
    points: 100,
    minutes: 35,
    batch: 7,
    description: "Identify the protocol that automatically provides network configuration to clients.",
    scenario: "A lab workstation receives its address and gateway automatically.",
    objectives: ["Analyse the supplied fictional evidence", "Identify the relevant security concept", "Explain the finding and its defensive significance"],
    hints: ["Focus on the security property described in the scenario.", "Consider the control or concept that addresses this issue.", "The expected answer is DHCP."],
    flag: "PF{DHCP}",
    image: "https://images.unsplash.com/photo-1515879218367-8466d910aaa4?w=1000",
  },
  {
    id: "ai-24",
    title: "Sensitive Output Review",
    category: "AI Security",
    difficulty: "Beginner",
    points: 100,
    minutes: 35,
    batch: 7,
    description: "Identify the AI privacy risk of revealing confidential information in generated responses.",
    scenario: "A fictional assistant accidentally includes private training records in an answer.",
    objectives: ["Analyse the supplied fictional evidence", "Identify the relevant security concept", "Explain the finding and its defensive significance"],
    hints: ["Focus on the security property described in the scenario.", "Consider the control or concept that addresses this issue.", "The expected answer is DATA LEAKAGE."],
    flag: "PF{DATA_LEAKAGE}",
    image: "https://images.unsplash.com/photo-1515879218367-8466d910aaa4?w=1000",
  },
  {
    id: "web-25",
    title: "Access Control Audit",
    category: "Web Security",
    difficulty: "Intermediate",
    points: 200,
    minutes: 50,
    batch: 7,
    description: "Identify the principle requiring each account to receive only the permissions needed for its role.",
    scenario: "A fictional application grants excessive permissions to ordinary users.",
    objectives: ["Analyse the supplied fictional evidence", "Identify the relevant security concept", "Explain the finding and its defensive significance"],
    hints: ["Focus on the security property described in the scenario.", "Consider the control or concept that addresses this issue.", "The expected answer is LEAST PRIVILEGE."],
    flag: "PF{LEAST_PRIVILEGE}",
    image: "https://images.unsplash.com/photo-1515879218367-8466d910aaa4?w=1000",
  },
  {
    id: "linux-26",
    title: "Permission Principle",
    category: "Linux",
    difficulty: "Intermediate",
    points: 200,
    minutes: 50,
    batch: 7,
    description: "Identify the security principle behind restricting sensitive files to authorised users.",
    scenario: "A fictional host contains records that should not be world-readable.",
    objectives: ["Analyse the supplied fictional evidence", "Identify the relevant security concept", "Explain the finding and its defensive significance"],
    hints: ["Focus on the security property described in the scenario.", "Consider the control or concept that addresses this issue.", "The expected answer is LEAST PRIVILEGE."],
    flag: "PF{LEAST_PRIVILEGE}",
    image: "https://images.unsplash.com/photo-1515879218367-8466d910aaa4?w=1000",
  },
  {
    id: "crypto-27",
    title: "Hash Collision Concept",
    category: "Cryptography",
    difficulty: "Advanced",
    points: 350,
    minutes: 70,
    batch: 7,
    description: "Identify the event in which two distinct inputs produce the same hash output.",
    scenario: "A cryptography lesson compares two different inputs with matching digest values.",
    objectives: ["Analyse the supplied fictional evidence", "Identify the relevant security concept", "Explain the finding and its defensive significance"],
    hints: ["Focus on the security property described in the scenario.", "Consider the control or concept that addresses this issue.", "The expected answer is COLLISION."],
    flag: "PF{COLLISION}",
    image: "https://images.unsplash.com/photo-1515879218367-8466d910aaa4?w=1000",
  },
  {
    id: "forensics-28",
    title: "Volatile Evidence",
    category: "Forensics",
    difficulty: "Advanced",
    points: 350,
    minutes: 70,
    batch: 7,
    description: "Identify the category of system information that may disappear when a device loses power.",
    scenario: "An incident team prioritises collecting temporary system state in a lab scenario.",
    objectives: ["Analyse the supplied fictional evidence", "Identify the relevant security concept", "Explain the finding and its defensive significance"],
    hints: ["Focus on the security property described in the scenario.", "Consider the control or concept that addresses this issue.", "The expected answer is VOLATILE DATA."],
    flag: "PF{VOLATILE_DATA}",
    image: "https://images.unsplash.com/photo-1515879218367-8466d910aaa4?w=1000",
  },
  {
    id: "network-29",
    title: "Encrypted Web Transport",
    category: "Networking",
    difficulty: "Professional",
    points: 550,
    minutes: 85,
    batch: 7,
    description: "Identify the protocol used to protect HTTP communication with TLS.",
    scenario: "A training site requires encrypted browser communication.",
    objectives: ["Analyse the supplied fictional evidence", "Identify the relevant security concept", "Explain the finding and its defensive significance"],
    hints: ["Focus on the security property described in the scenario.", "Consider the control or concept that addresses this issue.", "The expected answer is HTTPS."],
    flag: "PF{HTTPS}",
    image: "https://images.unsplash.com/photo-1515879218367-8466d910aaa4?w=1000",
  },
  {
    id: "ai-30",
    title: "Human Oversight",
    category: "AI Security",
    difficulty: "Professional",
    points: 550,
    minutes: 85,
    batch: 7,
    description: "Identify the governance control requiring a person to review consequential AI decisions.",
    scenario: "A fictional decision-support tool must not make final high-impact decisions alone.",
    objectives: ["Analyse the supplied fictional evidence", "Identify the relevant security concept", "Explain the finding and its defensive significance"],
    hints: ["Focus on the security property described in the scenario.", "Consider the control or concept that addresses this issue.", "The expected answer is HUMAN OVERSIGHT."],
    flag: "PF{HUMAN_OVERSIGHT}",
    image: "https://images.unsplash.com/photo-1515879218367-8466d910aaa4?w=1000",
  },
  {
    id: "web-31",
    title: "Session Lifecycle Review",
    category: "Web Security",
    difficulty: "Beginner",
    points: 100,
    minutes: 35,
    batch: 8,
    description: "Identify the action that invalidates a session after a user signs out.",
    scenario: "A training application must prevent a signed-out session from remaining usable.",
    objectives: ["Analyse the supplied fictional evidence", "Identify the relevant security concept", "Explain the finding and its defensive significance"],
    hints: ["Focus on the security property described in the scenario.", "Consider the control or concept that addresses this issue.", "The expected answer is SESSION INVALIDATION."],
    flag: "PF{SESSION_INVALIDATION}",
    image: "https://images.unsplash.com/photo-1515879218367-8466d910aaa4?w=1000",
  },
  {
    id: "linux-32",
    title: "Service Inventory",
    category: "Linux",
    difficulty: "Beginner",
    points: 100,
    minutes: 35,
    batch: 8,
    description: "Identify the system utility commonly used to inspect active services on a system using systemd.",
    scenario: "A simulated host inventory requires a list of service states.",
    objectives: ["Analyse the supplied fictional evidence", "Identify the relevant security concept", "Explain the finding and its defensive significance"],
    hints: ["Focus on the security property described in the scenario.", "Consider the control or concept that addresses this issue.", "The expected answer is SYSTEMCTL."],
    flag: "PF{SYSTEMCTL}",
    image: "https://images.unsplash.com/photo-1515879218367-8466d910aaa4?w=1000",
  },
  {
    id: "crypto-33",
    title: "Authenticated Encryption",
    category: "Cryptography",
    difficulty: "Intermediate",
    points: 200,
    minutes: 50,
    batch: 8,
    description: "Identify the encryption approach that provides confidentiality and integrity together.",
    scenario: "A fictional storage service needs encrypted records with tamper detection.",
    objectives: ["Analyse the supplied fictional evidence", "Identify the relevant security concept", "Explain the finding and its defensive significance"],
    hints: ["Focus on the security property described in the scenario.", "Consider the control or concept that addresses this issue.", "The expected answer is AEAD."],
    flag: "PF{AEAD}",
    image: "https://images.unsplash.com/photo-1515879218367-8466d910aaa4?w=1000",
  },
  {
    id: "forensics-34",
    title: "File Signature",
    category: "Forensics",
    difficulty: "Intermediate",
    points: 200,
    minutes: 50,
    batch: 8,
    description: "Identify the byte pattern commonly used to recognise a file format independently of its extension.",
    scenario: "A forensic worksheet shows a file whose extension conflicts with its header bytes.",
    objectives: ["Analyse the supplied fictional evidence", "Identify the relevant security concept", "Explain the finding and its defensive significance"],
    hints: ["Focus on the security property described in the scenario.", "Consider the control or concept that addresses this issue.", "The expected answer is MAGIC BYTES."],
    flag: "PF{MAGIC_BYTES}",
    image: "https://images.unsplash.com/photo-1515879218367-8466d910aaa4?w=1000",
  },
  {
    id: "network-35",
    title: "Network Segmentation",
    category: "Networking",
    difficulty: "Advanced",
    points: 350,
    minutes: 70,
    batch: 8,
    description: "Identify the design practice that separates systems into isolated logical network zones.",
    scenario: "A fictional campus separates guest and administrative devices.",
    objectives: ["Analyse the supplied fictional evidence", "Identify the relevant security concept", "Explain the finding and its defensive significance"],
    hints: ["Focus on the security property described in the scenario.", "Consider the control or concept that addresses this issue.", "The expected answer is SEGMENTATION."],
    flag: "PF{SEGMENTATION}",
    image: "https://images.unsplash.com/photo-1515879218367-8466d910aaa4?w=1000",
  },
  {
    id: "ai-36",
    title: "Model Evaluation",
    category: "AI Security",
    difficulty: "Advanced",
    points: 350,
    minutes: 70,
    batch: 8,
    description: "Identify the process of testing a model against defined performance and safety criteria before deployment.",
    scenario: "A fictional team validates a model against a held-out evaluation set.",
    objectives: ["Analyse the supplied fictional evidence", "Identify the relevant security concept", "Explain the finding and its defensive significance"],
    hints: ["Focus on the security property described in the scenario.", "Consider the control or concept that addresses this issue.", "The expected answer is MODEL EVALUATION."],
    flag: "PF{MODEL_EVALUATION}",
    image: "https://images.unsplash.com/photo-1515879218367-8466d910aaa4?w=1000",
  },
  {
    id: "web-37",
    title: "Header Policy Review - Set 8",
    category: "Web Security",
    difficulty: "Professional",
    points: 550,
    minutes: 85,
    batch: 8,
    description: "Review a fictional response policy and identify the browser directive that restricts permitted content sources.",
    scenario: "A training portal has a content policy but its source restriction is absent.",
    objectives: ["Analyse the supplied fictional evidence", "Identify the relevant security concept", "Explain the finding and its defensive significance"],
    hints: ["Focus on the security property described in the scenario.", "Consider the control or concept that addresses this issue.", "The expected answer is CONTENT SECURITY POLICY."],
    flag: "PF{CONTENT_SECURITY_POLICY}",
    image: "https://images.unsplash.com/photo-1515879218367-8466d910aaa4?w=1000",
  },
  {
    id: "linux-38",
    title: "File Integrity Baseline - Set 8",
    category: "Linux",
    difficulty: "Professional",
    points: 550,
    minutes: 85,
    batch: 8,
    description: "Identify the process of comparing file checksums against a trusted baseline.",
    scenario: "A lab report records checksums before and after a controlled change.",
    objectives: ["Analyse the supplied fictional evidence", "Identify the relevant security concept", "Explain the finding and its defensive significance"],
    hints: ["Focus on the security property described in the scenario.", "Consider the control or concept that addresses this issue.", "The expected answer is INTEGRITY MONITORING."],
    flag: "PF{INTEGRITY_MONITORING}",
    image: "https://images.unsplash.com/photo-1515879218367-8466d910aaa4?w=1000",
  },
  {
    id: "crypto-39",
    title: "Key Rotation - Set 9",
    category: "Cryptography",
    difficulty: "Beginner",
    points: 100,
    minutes: 35,
    batch: 9,
    description: "Identify the practice of periodically replacing cryptographic keys under a controlled policy.",
    scenario: "A training service has a documented key lifecycle.",
    objectives: ["Analyse the supplied fictional evidence", "Identify the relevant security concept", "Explain the finding and its defensive significance"],
    hints: ["Focus on the security property described in the scenario.", "Consider the control or concept that addresses this issue.", "The expected answer is KEY ROTATION."],
    flag: "PF{KEY_ROTATION}",
    image: "https://images.unsplash.com/photo-1515879218367-8466d910aaa4?w=1000",
  },
  {
    id: "forensics-40",
    title: "Memory Analysis - Set 9",
    category: "Forensics",
    difficulty: "Beginner",
    points: 100,
    minutes: 35,
    batch: 9,
    description: "Identify the forensic examination of a captured system memory image.",
    scenario: "A simulated incident includes a preserved RAM image for analysis.",
    objectives: ["Analyse the supplied fictional evidence", "Identify the relevant security concept", "Explain the finding and its defensive significance"],
    hints: ["Focus on the security property described in the scenario.", "Consider the control or concept that addresses this issue.", "The expected answer is MEMORY FORENSICS."],
    flag: "PF{MEMORY_FORENSICS}",
    image: "https://images.unsplash.com/photo-1515879218367-8466d910aaa4?w=1000",
  },
  {
    id: "network-41",
    title: "Monitoring Alert - Set 9",
    category: "Networking",
    difficulty: "Intermediate",
    points: 200,
    minutes: 50,
    batch: 9,
    description: "Identify the system that detects suspicious network activity and raises alerts for investigation.",
    scenario: "A fictional security team reviews alerts from passive network monitoring.",
    objectives: ["Analyse the supplied fictional evidence", "Identify the relevant security concept", "Explain the finding and its defensive significance"],
    hints: ["Focus on the security property described in the scenario.", "Consider the control or concept that addresses this issue.", "The expected answer is IDS."],
    flag: "PF{IDS}",
    image: "https://images.unsplash.com/photo-1515879218367-8466d910aaa4?w=1000",
  },
  {
    id: "ai-42",
    title: "Training Data Poisoning - Set 9",
    category: "AI Security",
    difficulty: "Intermediate",
    points: 200,
    minutes: 50,
    batch: 9,
    description: "Identify the risk of manipulating data used to train a machine learning model.",
    scenario: "A fictional dataset contains intentionally corrupted training examples.",
    objectives: ["Analyse the supplied fictional evidence", "Identify the relevant security concept", "Explain the finding and its defensive significance"],
    hints: ["Focus on the security property described in the scenario.", "Consider the control or concept that addresses this issue.", "The expected answer is DATA POISONING."],
    flag: "PF{DATA_POISONING}",
    image: "https://images.unsplash.com/photo-1515879218367-8466d910aaa4?w=1000",
  },
  {
    id: "web-43",
    title: "Cross-Origin Boundary - Set 9",
    category: "Web Security",
    difficulty: "Advanced",
    points: 350,
    minutes: 70,
    batch: 9,
    description: "Identify the browser policy that controls whether another origin can read selected responses.",
    scenario: "A fictional API must restrict cross-origin access to trusted origins.",
    objectives: ["Analyse the supplied fictional evidence", "Identify the relevant security concept", "Explain the finding and its defensive significance"],
    hints: ["Focus on the security property described in the scenario.", "Consider the control or concept that addresses this issue.", "The expected answer is CORS."],
    flag: "PF{CORS}",
    image: "https://images.unsplash.com/photo-1515879218367-8466d910aaa4?w=1000",
  },
  {
    id: "linux-44",
    title: "Log Rotation Policy - Set 9",
    category: "Linux",
    difficulty: "Advanced",
    points: 350,
    minutes: 70,
    batch: 9,
    description: "Identify the practice that archives and manages older log files to control storage use.",
    scenario: "A simulated server is filling its disk with historical logs.",
    objectives: ["Analyse the supplied fictional evidence", "Identify the relevant security concept", "Explain the finding and its defensive significance"],
    hints: ["Focus on the security property described in the scenario.", "Consider the control or concept that addresses this issue.", "The expected answer is LOG ROTATION."],
    flag: "PF{LOG_ROTATION}",
    image: "https://images.unsplash.com/photo-1515879218367-8466d910aaa4?w=1000",
  },
  {
    id: "crypto-45",
    title: "Salted Password Storage - Set 9",
    category: "Cryptography",
    difficulty: "Professional",
    points: 550,
    minutes: 85,
    batch: 9,
    description: "Identify the random value added before hashing a password to reduce precomputed lookup effectiveness.",
    scenario: "A fictional authentication database stores unique random values with password hashes.",
    objectives: ["Analyse the supplied fictional evidence", "Identify the relevant security concept", "Explain the finding and its defensive significance"],
    hints: ["Focus on the security property described in the scenario.", "Consider the control or concept that addresses this issue.", "The expected answer is SALT."],
    flag: "PF{SALT}",
    image: "https://images.unsplash.com/photo-1515879218367-8466d910aaa4?w=1000",
  },
  {
    id: "forensics-46",
    title: "Timestamp Normalisation - Set 9",
    category: "Forensics",
    difficulty: "Professional",
    points: 550,
    minutes: 85,
    batch: 9,
    description: "Identify the process of converting event timestamps to a consistent time standard for correlation.",
    scenario: "A case file combines records from systems in different time zones.",
    objectives: ["Analyse the supplied fictional evidence", "Identify the relevant security concept", "Explain the finding and its defensive significance"],
    hints: ["Focus on the security property described in the scenario.", "Consider the control or concept that addresses this issue.", "The expected answer is UTC NORMALISATION."],
    flag: "PF{UTC_NORMALISATION}",
    image: "https://images.unsplash.com/photo-1515879218367-8466d910aaa4?w=1000",
  },
  {
    id: "network-47",
    title: "Name Resolution - Set 10",
    category: "Networking",
    difficulty: "Beginner",
    points: 100,
    minutes: 35,
    batch: 10,
    description: "Identify the service that translates domain names into IP addresses.",
    scenario: "A fictional client cannot resolve a training hostname.",
    objectives: ["Analyse the supplied fictional evidence", "Identify the relevant security concept", "Explain the finding and its defensive significance"],
    hints: ["Focus on the security property described in the scenario.", "Consider the control or concept that addresses this issue.", "The expected answer is DNS."],
    flag: "PF{DNS}",
    image: "https://images.unsplash.com/photo-1515879218367-8466d910aaa4?w=1000",
  },
  {
    id: "ai-48",
    title: "Model Extraction - Set 10",
    category: "AI Security",
    difficulty: "Beginner",
    points: 100,
    minutes: 35,
    batch: 10,
    description: "Identify the risk of reproducing a model by systematically querying its outputs.",
    scenario: "A fictional service exposes predictions through an API and faces intellectual property concerns.",
    objectives: ["Analyse the supplied fictional evidence", "Identify the relevant security concept", "Explain the finding and its defensive significance"],
    hints: ["Focus on the security property described in the scenario.", "Consider the control or concept that addresses this issue.", "The expected answer is MODEL EXTRACTION."],
    flag: "PF{MODEL_EXTRACTION}",
    image: "https://images.unsplash.com/photo-1515879218367-8466d910aaa4?w=1000",
  },
  {
    id: "web-49",
    title: "Input Validation Review - Set 10",
    category: "Web Security",
    difficulty: "Intermediate",
    points: 200,
    minutes: 50,
    batch: 10,
    description: "Identify the control that ensures supplied values match an expected format before processing.",
    scenario: "A booking form accepts unexpected values in a simulation.",
    objectives: ["Analyse the supplied fictional evidence", "Identify the relevant security concept", "Explain the finding and its defensive significance"],
    hints: ["Focus on the security property described in the scenario.", "Consider the control or concept that addresses this issue.", "The expected answer is INPUT VALIDATION."],
    flag: "PF{INPUT_VALIDATION}",
    image: "https://images.unsplash.com/photo-1515879218367-8466d910aaa4?w=1000",
  },
  {
    id: "linux-50",
    title: "Account Review - Set 10",
    category: "Linux",
    difficulty: "Intermediate",
    points: 200,
    minutes: 50,
    batch: 10,
    description: "Identify the file that stores local user account details on a typical Linux system.",
    scenario: "An offline training image contains a local account inventory.",
    objectives: ["Analyse the supplied fictional evidence", "Identify the relevant security concept", "Explain the finding and its defensive significance"],
    hints: ["Focus on the security property described in the scenario.", "Consider the control or concept that addresses this issue.", "The expected answer is PASSWD."],
    flag: "PF{PASSWD}",
    image: "https://images.unsplash.com/photo-1515879218367-8466d910aaa4?w=1000",
  },
  {
    id: "crypto-51",
    title: "Asymmetric Key Pair - Set 10",
    category: "Cryptography",
    difficulty: "Advanced",
    points: 350,
    minutes: 70,
    batch: 10,
    description: "Identify the public component of an asymmetric key pair that can be shared for verification or encryption.",
    scenario: "A training certificate publishes one key while protecting its counterpart.",
    objectives: ["Analyse the supplied fictional evidence", "Identify the relevant security concept", "Explain the finding and its defensive significance"],
    hints: ["Focus on the security property described in the scenario.", "Consider the control or concept that addresses this issue.", "The expected answer is PUBLIC KEY."],
    flag: "PF{PUBLIC_KEY}",
    image: "https://images.unsplash.com/photo-1515879218367-8466d910aaa4?w=1000",
  },
  {
    id: "forensics-52",
    title: "Evidence Chain - Set 10",
    category: "Forensics",
    difficulty: "Advanced",
    points: 350,
    minutes: 70,
    batch: 10,
    description: "Identify the documented record of who handled evidence and when.",
    scenario: "A fictional investigation requires proof that an evidence item remained accountable.",
    objectives: ["Analyse the supplied fictional evidence", "Identify the relevant security concept", "Explain the finding and its defensive significance"],
    hints: ["Focus on the security property described in the scenario.", "Consider the control or concept that addresses this issue.", "The expected answer is CHAIN OF CUSTODY."],
    flag: "PF{CHAIN_OF_CUSTODY}",
    image: "https://images.unsplash.com/photo-1515879218367-8466d910aaa4?w=1000",
  },
  {
    id: "network-53",
    title: "Address Assignment - Set 10",
    category: "Networking",
    difficulty: "Professional",
    points: 550,
    minutes: 85,
    batch: 10,
    description: "Identify the protocol that automatically provides network configuration to clients.",
    scenario: "A lab workstation receives its address and gateway automatically.",
    objectives: ["Analyse the supplied fictional evidence", "Identify the relevant security concept", "Explain the finding and its defensive significance"],
    hints: ["Focus on the security property described in the scenario.", "Consider the control or concept that addresses this issue.", "The expected answer is DHCP."],
    flag: "PF{DHCP}",
    image: "https://images.unsplash.com/photo-1515879218367-8466d910aaa4?w=1000",
  },
  {
    id: "ai-54",
    title: "Sensitive Output Review - Set 10",
    category: "AI Security",
    difficulty: "Professional",
    points: 550,
    minutes: 85,
    batch: 10,
    description: "Identify the AI privacy risk of revealing confidential information in generated responses.",
    scenario: "A fictional assistant accidentally includes private training records in an answer.",
    objectives: ["Analyse the supplied fictional evidence", "Identify the relevant security concept", "Explain the finding and its defensive significance"],
    hints: ["Focus on the security property described in the scenario.", "Consider the control or concept that addresses this issue.", "The expected answer is DATA LEAKAGE."],
    flag: "PF{DATA_LEAKAGE}",
    image: "https://images.unsplash.com/photo-1515879218367-8466d910aaa4?w=1000",
  },
  {
    id: "web-55",
    title: "Access Control Audit - Set 11",
    category: "AI Security",
    difficulty: "Beginner",
    points: 100,
    minutes: 35,
    batch: 11,
    description: "Identify the principle requiring each account to receive only the permissions needed for its role.",
    scenario: "A fictional application grants excessive permissions to ordinary users.",
    objectives: ["Analyse the supplied fictional evidence", "Identify the relevant security concept", "Explain the finding and its defensive significance"],
    hints: ["Focus on the security property described in the scenario.", "Consider the control or concept that addresses this issue.", "The expected answer is LEAST PRIVILEGE."],
    flag: "PF{LEAST_PRIVILEGE}",
    image: "https://images.unsplash.com/photo-1515879218367-8466d910aaa4?w=1000",
  },
  {
    id: "linux-56",
    title: "Permission Principle - Set 11",
    category: "Linux",
    difficulty: "Beginner",
    points: 100,
    minutes: 35,
    batch: 11,
    description: "Identify the security principle behind restricting sensitive files to authorised users.",
    scenario: "A fictional host contains records that should not be world-readable.",
    objectives: ["Analyse the supplied fictional evidence", "Identify the relevant security concept", "Explain the finding and its defensive significance"],
    hints: ["Focus on the security property described in the scenario.", "Consider the control or concept that addresses this issue.", "The expected answer is LEAST PRIVILEGE."],
    flag: "PF{LEAST_PRIVILEGE}",
    image: "https://images.unsplash.com/photo-1515879218367-8466d910aaa4?w=1000",
  },
  {
    id: "crypto-57",
    title: "Hash Collision Concept - Set 11",
    category: "Cryptography",
    difficulty: "Intermediate",
    points: 200,
    minutes: 50,
    batch: 11,
    description: "Identify the event in which two distinct inputs produce the same hash output.",
    scenario: "A cryptography lesson compares two different inputs with matching digest values.",
    objectives: ["Analyse the supplied fictional evidence", "Identify the relevant security concept", "Explain the finding and its defensive significance"],
    hints: ["Focus on the security property described in the scenario.", "Consider the control or concept that addresses this issue.", "The expected answer is COLLISION."],
    flag: "PF{COLLISION}",
    image: "https://images.unsplash.com/photo-1515879218367-8466d910aaa4?w=1000",
  },
  {
    id: "forensics-58",
    title: "Volatile Evidence - Set 11",
    category: "Forensics",
    difficulty: "Intermediate",
    points: 200,
    minutes: 50,
    batch: 11,
    description: "Identify the category of system information that may disappear when a device loses power.",
    scenario: "An incident team prioritises collecting temporary system state in a lab scenario.",
    objectives: ["Analyse the supplied fictional evidence", "Identify the relevant security concept", "Explain the finding and its defensive significance"],
    hints: ["Focus on the security property described in the scenario.", "Consider the control or concept that addresses this issue.", "The expected answer is VOLATILE DATA."],
    flag: "PF{VOLATILE_DATA}",
    image: "https://images.unsplash.com/photo-1515879218367-8466d910aaa4?w=1000",
  },
  {
    id: "network-59",
    title: "Encrypted Web Transport - Set 11",
    category: "Networking",
    difficulty: "Advanced",
    points: 350,
    minutes: 70,
    batch: 11,
    description: "Identify the protocol used to protect HTTP communication with TLS.",
    scenario: "A training site requires encrypted browser communication.",
    objectives: ["Analyse the supplied fictional evidence", "Identify the relevant security concept", "Explain the finding and its defensive significance"],
    hints: ["Focus on the security property described in the scenario.", "Consider the control or concept that addresses this issue.", "The expected answer is HTTPS."],
    flag: "PF{HTTPS}",
    image: "https://images.unsplash.com/photo-1515879218367-8466d910aaa4?w=1000",
  },
  {
    id: "ai-60",
    title: "Human Oversight - Set 11",
    category: "AI Security",
    difficulty: "Advanced",
    points: 350,
    minutes: 70,
    batch: 11,
    description: "Identify the governance control requiring a person to review consequential AI decisions.",
    scenario: "A fictional decision-support tool must not make final high-impact decisions alone.",
    objectives: ["Analyse the supplied fictional evidence", "Identify the relevant security concept", "Explain the finding and its defensive significance"],
    hints: ["Focus on the security property described in the scenario.", "Consider the control or concept that addresses this issue.", "The expected answer is HUMAN OVERSIGHT."],
    flag: "PF{HUMAN_OVERSIGHT}",
    image: "https://images.unsplash.com/photo-1515879218367-8466d910aaa4?w=1000",
  },
  {
    id: "web-61",
    title: "Session Lifecycle Review - Set 11",
    category: "Web Security",
    difficulty: "Professional",
    points: 550,
    minutes: 85,
    batch: 11,
    description: "Identify the action that invalidates a session after a user signs out.",
    scenario: "A training application must prevent a signed-out session from remaining usable.",
    objectives: ["Analyse the supplied fictional evidence", "Identify the relevant security concept", "Explain the finding and its defensive significance"],
    hints: ["Focus on the security property described in the scenario.", "Consider the control or concept that addresses this issue.", "The expected answer is SESSION INVALIDATION."],
    flag: "PF{SESSION_INVALIDATION}",
    image: "https://images.unsplash.com/photo-1515879218367-8466d910aaa4?w=1000",
  },
  {
    id: "linux-62",
    title: "Service Inventory - Set 11",
    category: "Linux",
    difficulty: "Professional",
    points: 550,
    minutes: 85,
    batch: 11,
    description: "Identify the system utility commonly used to inspect active services on a system using systemd.",
    scenario: "A simulated host inventory requires a list of service states.",
    objectives: ["Analyse the supplied fictional evidence", "Identify the relevant security concept", "Explain the finding and its defensive significance"],
    hints: ["Focus on the security property described in the scenario.", "Consider the control or concept that addresses this issue.", "The expected answer is SYSTEMCTL."],
    flag: "PF{SYSTEMCTL}",
    image: "https://images.unsplash.com/photo-1515879218367-8466d910aaa4?w=1000",
  },
  {
    id: "crypto-63",
    title: "Authenticated Encryption - Set 12",
    category: "Cryptography",
    difficulty: "Beginner",
    points: 100,
    minutes: 35,
    batch: 12,
    description: "Identify the encryption approach that provides confidentiality and integrity together.",
    scenario: "A fictional storage service needs encrypted records with tamper detection.",
    objectives: ["Analyse the supplied fictional evidence", "Identify the relevant security concept", "Explain the finding and its defensive significance"],
    hints: ["Focus on the security property described in the scenario.", "Consider the control or concept that addresses this issue.", "The expected answer is AEAD."],
    flag: "PF{AEAD}",
    image: "https://images.unsplash.com/photo-1515879218367-8466d910aaa4?w=1000",
  },
  {
    id: "forensics-64",
    title: "File Signature - Set 12",
    category: "Forensics",
    difficulty: "Beginner",
    points: 100,
    minutes: 35,
    batch: 12,
    description: "Identify the byte pattern commonly used to recognise a file format independently of its extension.",
    scenario: "A forensic worksheet shows a file whose extension conflicts with its header bytes.",
    objectives: ["Analyse the supplied fictional evidence", "Identify the relevant security concept", "Explain the finding and its defensive significance"],
    hints: ["Focus on the security property described in the scenario.", "Consider the control or concept that addresses this issue.", "The expected answer is MAGIC BYTES."],
    flag: "PF{MAGIC_BYTES}",
    image: "https://images.unsplash.com/photo-1515879218367-8466d910aaa4?w=1000",
  },
  {
    id: "network-65",
    title: "Network Segmentation - Set 12",
    category: "Networking",
    difficulty: "Intermediate",
    points: 200,
    minutes: 50,
    batch: 12,
    description: "Identify the design practice that separates systems into isolated logical network zones.",
    scenario: "A fictional campus separates guest and administrative devices.",
    objectives: ["Analyse the supplied fictional evidence", "Identify the relevant security concept", "Explain the finding and its defensive significance"],
    hints: ["Focus on the security property described in the scenario.", "Consider the control or concept that addresses this issue.", "The expected answer is SEGMENTATION."],
    flag: "PF{SEGMENTATION}",
    image: "https://images.unsplash.com/photo-1515879218367-8466d910aaa4?w=1000",
  },
  {
    id: "ai-66",
    title: "Model Evaluation - Set 12",
    category: "AI Security",
    difficulty: "Intermediate",
    points: 200,
    minutes: 50,
    batch: 12,
    description: "Identify the process of testing a model against defined performance and safety criteria before deployment.",
    scenario: "A fictional team validates a model against a held-out evaluation set.",
    objectives: ["Analyse the supplied fictional evidence", "Identify the relevant security concept", "Explain the finding and its defensive significance"],
    hints: ["Focus on the security property described in the scenario.", "Consider the control or concept that addresses this issue.", "The expected answer is MODEL EVALUATION."],
    flag: "PF{MODEL_EVALUATION}",
    image: "https://images.unsplash.com/photo-1515879218367-8466d910aaa4?w=1000",
  },
  {
    id: "web-67",
    title: "Header Policy Review - Set 12",
    category: "Web Security",
    difficulty: "Advanced",
    points: 350,
    minutes: 70,
    batch: 12,
    description: "Review a fictional response policy and identify the browser directive that restricts permitted content sources.",
    scenario: "A training portal has a content policy but its source restriction is absent.",
    objectives: ["Analyse the supplied fictional evidence", "Identify the relevant security concept", "Explain the finding and its defensive significance"],
    hints: ["Focus on the security property described in the scenario.", "Consider the control or concept that addresses this issue.", "The expected answer is CONTENT SECURITY POLICY."],
    flag: "PF{CONTENT_SECURITY_POLICY}",
    image: "https://images.unsplash.com/photo-1515879218367-8466d910aaa4?w=1000",
  },
  {
    id: "linux-68",
    title: "File Integrity Baseline - Set 12",
    category: "Linux",
    difficulty: "Advanced",
    points: 350,
    minutes: 70,
    batch: 12,
    description: "Identify the process of comparing file checksums against a trusted baseline.",
    scenario: "A lab report records checksums before and after a controlled change.",
    objectives: ["Analyse the supplied fictional evidence", "Identify the relevant security concept", "Explain the finding and its defensive significance"],
    hints: ["Focus on the security property described in the scenario.", "Consider the control or concept that addresses this issue.", "The expected answer is INTEGRITY MONITORING."],
    flag: "PF{INTEGRITY_MONITORING}",
    image: "https://images.unsplash.com/photo-1515879218367-8466d910aaa4?w=1000",
  },
  {
    id: "crypto-69",
    title: "Key Rotation - Set 12",
    category: "Cryptography",
    difficulty: "Professional",
    points: 550,
    minutes: 85,
    batch: 12,
    description: "Identify the practice of periodically replacing cryptographic keys under a controlled policy.",
    scenario: "A training service has a documented key lifecycle.",
    objectives: ["Analyse the supplied fictional evidence", "Identify the relevant security concept", "Explain the finding and its defensive significance"],
    hints: ["Focus on the security property described in the scenario.", "Consider the control or concept that addresses this issue.", "The expected answer is KEY ROTATION."],
    flag: "PF{KEY_ROTATION}",
    image: "https://images.unsplash.com/photo-1515879218367-8466d910aaa4?w=1000",
  },
  {
    id: "forensics-70",
    title: "Memory Analysis - Set 12",
    category: "Forensics",
    difficulty: "Professional",
    points: 550,
    minutes: 85,
    batch: 12,
    description: "Identify the forensic examination of a captured system memory image.",
    scenario: "A simulated incident includes a preserved RAM image for analysis.",
    objectives: ["Analyse the supplied fictional evidence", "Identify the relevant security concept", "Explain the finding and its defensive significance"],
    hints: ["Focus on the security property described in the scenario.", "Consider the control or concept that addresses this issue.", "The expected answer is MEMORY FORENSICS."],
    flag: "PF{MEMORY_FORENSICS}",
    image: "https://images.unsplash.com/photo-1515879218367-8466d910aaa4?w=1000",
  },
  {
    id: "network-71",
    title: "Monitoring Alert - Set 13",
    category: "Networking",
    difficulty: "Beginner",
    points: 100,
    minutes: 35,
    batch: 13,
    description: "Identify the system that detects suspicious network activity and raises alerts for investigation.",
    scenario: "A fictional security team reviews alerts from passive network monitoring.",
    objectives: ["Analyse the supplied fictional evidence", "Identify the relevant security concept", "Explain the finding and its defensive significance"],
    hints: ["Focus on the security property described in the scenario.", "Consider the control or concept that addresses this issue.", "The expected answer is IDS."],
    flag: "PF{IDS}",
    image: "https://images.unsplash.com/photo-1515879218367-8466d910aaa4?w=1000",
  },
  {
    id: "ai-72",
    title: "Training Data Poisoning - Set 13",
    category: "AI Security",
    difficulty: "Beginner",
    points: 100,
    minutes: 35,
    batch: 13,
    description: "Identify the risk of manipulating data used to train a machine learning model.",
    scenario: "A fictional dataset contains intentionally corrupted training examples.",
    objectives: ["Analyse the supplied fictional evidence", "Identify the relevant security concept", "Explain the finding and its defensive significance"],
    hints: ["Focus on the security property described in the scenario.", "Consider the control or concept that addresses this issue.", "The expected answer is DATA POISONING."],
    flag: "PF{DATA_POISONING}",
    image: "https://images.unsplash.com/photo-1515879218367-8466d910aaa4?w=1000",
  },
  {
    id: "web-73",
    title: "Cross-Origin Boundary - Set 13",
    category: "Web Security",
    difficulty: "Intermediate",
    points: 200,
    minutes: 50,
    batch: 13,
    description: "Identify the browser policy that controls whether another origin can read selected responses.",
    scenario: "A fictional API must restrict cross-origin access to trusted origins.",
    objectives: ["Analyse the supplied fictional evidence", "Identify the relevant security concept", "Explain the finding and its defensive significance"],
    hints: ["Focus on the security property described in the scenario.", "Consider the control or concept that addresses this issue.", "The expected answer is CORS."],
    flag: "PF{CORS}",
    image: "https://images.unsplash.com/photo-1515879218367-8466d910aaa4?w=1000",
  },
  {
    id: "linux-74",
    title: "Log Rotation Policy - Set 13",
    category: "Linux",
    difficulty: "Intermediate",
    points: 200,
    minutes: 50,
    batch: 13,
    description: "Identify the practice that archives and manages older log files to control storage use.",
    scenario: "A simulated server is filling its disk with historical logs.",
    objectives: ["Analyse the supplied fictional evidence", "Identify the relevant security concept", "Explain the finding and its defensive significance"],
    hints: ["Focus on the security property described in the scenario.", "Consider the control or concept that addresses this issue.", "The expected answer is LOG ROTATION."],
    flag: "PF{LOG_ROTATION}",
    image: "https://images.unsplash.com/photo-1515879218367-8466d910aaa4?w=1000",
  },
  {
    id: "crypto-75",
    title: "Salted Password Storage - Set 13",
    category: "Cryptography",
    difficulty: "Advanced",
    points: 350,
    minutes: 70,
    batch: 13,
    description: "Identify the random value added before hashing a password to reduce precomputed lookup effectiveness.",
    scenario: "A fictional authentication database stores unique random values with password hashes.",
    objectives: ["Analyse the supplied fictional evidence", "Identify the relevant security concept", "Explain the finding and its defensive significance"],
    hints: ["Focus on the security property described in the scenario.", "Consider the control or concept that addresses this issue.", "The expected answer is SALT."],
    flag: "PF{SALT}",
    image: "https://images.unsplash.com/photo-1515879218367-8466d910aaa4?w=1000",
  },
  {
    id: "forensics-76",
    title: "Timestamp Normalisation - Set 13",
    category: "Forensics",
    difficulty: "Advanced",
    points: 350,
    minutes: 70,
    batch: 13,
    description: "Identify the process of converting event timestamps to a consistent time standard for correlation.",
    scenario: "A case file combines records from systems in different time zones.",
    objectives: ["Analyse the supplied fictional evidence", "Identify the relevant security concept", "Explain the finding and its defensive significance"],
    hints: ["Focus on the security property described in the scenario.", "Consider the control or concept that addresses this issue.", "The expected answer is UTC NORMALISATION."],
    flag: "PF{UTC_NORMALISATION}",
    image: "https://images.unsplash.com/photo-1515879218367-8466d910aaa4?w=1000",
  },
  {
    id: "network-77",
    title: "Name Resolution - Set 13",
    category: "Networking",
    difficulty: "Professional",
    points: 550,
    minutes: 85,
    batch: 13,
    description: "Identify the service that translates domain names into IP addresses.",
    scenario: "A fictional client cannot resolve a training hostname.",
    objectives: ["Analyse the supplied fictional evidence", "Identify the relevant security concept", "Explain the finding and its defensive significance"],
    hints: ["Focus on the security property described in the scenario.", "Consider the control or concept that addresses this issue.", "The expected answer is DNS."],
    flag: "PF{DNS}",
    image: "https://images.unsplash.com/photo-1515879218367-8466d910aaa4?w=1000",
  },
  {
    id: "ai-78",
    title: "Model Extraction - Set 13",
    category: "AI Security",
    difficulty: "Professional",
    points: 550,
    minutes: 85,
    batch: 13,
    description: "Identify the risk of reproducing a model by systematically querying its outputs.",
    scenario: "A fictional service exposes predictions through an API and faces intellectual property concerns.",
    objectives: ["Analyse the supplied fictional evidence", "Identify the relevant security concept", "Explain the finding and its defensive significance"],
    hints: ["Focus on the security property described in the scenario.", "Consider the control or concept that addresses this issue.", "The expected answer is MODEL EXTRACTION."],
    flag: "PF{MODEL_EXTRACTION}",
    image: "https://images.unsplash.com/photo-1515879218367-8466d910aaa4?w=1000",
  },
  {
    id: "web-79",
    title: "Input Validation Review - Set 14",
    category: "Networking",
    difficulty: "Beginner",
    points: 100,
    minutes: 35,
    batch: 14,
    description: "Identify the control that ensures supplied values match an expected format before processing.",
    scenario: "A booking form accepts unexpected values in a simulation.",
    objectives: ["Analyse the supplied fictional evidence", "Identify the relevant security concept", "Explain the finding and its defensive significance"],
    hints: ["Focus on the security property described in the scenario.", "Consider the control or concept that addresses this issue.", "The expected answer is INPUT VALIDATION."],
    flag: "PF{INPUT_VALIDATION}",
    image: "https://images.unsplash.com/photo-1515879218367-8466d910aaa4?w=1000",
  },
  {
    id: "linux-80",
    title: "Account Review - Set 14",
    category: "Linux",
    difficulty: "Beginner",
    points: 100,
    minutes: 35,
    batch: 14,
    description: "Identify the file that stores local user account details on a typical Linux system.",
    scenario: "An offline training image contains a local account inventory.",
    objectives: ["Analyse the supplied fictional evidence", "Identify the relevant security concept", "Explain the finding and its defensive significance"],
    hints: ["Focus on the security property described in the scenario.", "Consider the control or concept that addresses this issue.", "The expected answer is PASSWD."],
    flag: "PF{PASSWD}",
    image: "https://images.unsplash.com/photo-1515879218367-8466d910aaa4?w=1000",
  },
  {
    id: "crypto-81",
    title: "Asymmetric Key Pair - Set 14",
    category: "Web Security",
    difficulty: "Intermediate",
    points: 200,
    minutes: 50,
    batch: 14,
    description: "Identify the public component of an asymmetric key pair that can be shared for verification or encryption.",
    scenario: "A training certificate publishes one key while protecting its counterpart.",
    objectives: ["Analyse the supplied fictional evidence", "Identify the relevant security concept", "Explain the finding and its defensive significance"],
    hints: ["Focus on the security property described in the scenario.", "Consider the control or concept that addresses this issue.", "The expected answer is PUBLIC KEY."],
    flag: "PF{PUBLIC_KEY}",
    image: "https://images.unsplash.com/photo-1515879218367-8466d910aaa4?w=1000",
  },
  {
    id: "forensics-82",
    title: "Evidence Chain - Set 14",
    category: "Forensics",
    difficulty: "Intermediate",
    points: 200,
    minutes: 50,
    batch: 14,
    description: "Identify the documented record of who handled evidence and when.",
    scenario: "A fictional investigation requires proof that an evidence item remained accountable.",
    objectives: ["Analyse the supplied fictional evidence", "Identify the relevant security concept", "Explain the finding and its defensive significance"],
    hints: ["Focus on the security property described in the scenario.", "Consider the control or concept that addresses this issue.", "The expected answer is CHAIN OF CUSTODY."],
    flag: "PF{CHAIN_OF_CUSTODY}",
    image: "https://images.unsplash.com/photo-1515879218367-8466d910aaa4?w=1000",
  },
  {
    id: "network-83",
    title: "Address Assignment - Set 14",
    category: "Networking",
    difficulty: "Advanced",
    points: 350,
    minutes: 70,
    batch: 14,
    description: "Identify the protocol that automatically provides network configuration to clients.",
    scenario: "A lab workstation receives its address and gateway automatically.",
    objectives: ["Analyse the supplied fictional evidence", "Identify the relevant security concept", "Explain the finding and its defensive significance"],
    hints: ["Focus on the security property described in the scenario.", "Consider the control or concept that addresses this issue.", "The expected answer is DHCP."],
    flag: "PF{DHCP}",
    image: "https://images.unsplash.com/photo-1515879218367-8466d910aaa4?w=1000",
  },
  {
    id: "ai-84",
    title: "Sensitive Output Review - Set 14",
    category: "Cryptography",
    difficulty: "Advanced",
    points: 350,
    minutes: 70,
    batch: 14,
    description: "Identify the AI privacy risk of revealing confidential information in generated responses.",
    scenario: "A fictional assistant accidentally includes private training records in an answer.",
    objectives: ["Analyse the supplied fictional evidence", "Identify the relevant security concept", "Explain the finding and its defensive significance"],
    hints: ["Focus on the security property described in the scenario.", "Consider the control or concept that addresses this issue.", "The expected answer is DATA LEAKAGE."],
    flag: "PF{DATA_LEAKAGE}",
    image: "https://images.unsplash.com/photo-1515879218367-8466d910aaa4?w=1000",
  },
  {
    id: "web-85",
    title: "Access Control Audit - Set 14",
    category: "Web Security",
    difficulty: "Professional",
    points: 550,
    minutes: 85,
    batch: 14,
    description: "Identify the principle requiring each account to receive only the permissions needed for its role.",
    scenario: "A fictional application grants excessive permissions to ordinary users.",
    objectives: ["Analyse the supplied fictional evidence", "Identify the relevant security concept", "Explain the finding and its defensive significance"],
    hints: ["Focus on the security property described in the scenario.", "Consider the control or concept that addresses this issue.", "The expected answer is LEAST PRIVILEGE."],
    flag: "PF{LEAST_PRIVILEGE}",
    image: "https://images.unsplash.com/photo-1515879218367-8466d910aaa4?w=1000",
  },
  {
    id: "linux-86",
    title: "Permission Principle - Set 14",
    category: "Linux",
    difficulty: "Professional",
    points: 550,
    minutes: 85,
    batch: 14,
    description: "Identify the security principle behind restricting sensitive files to authorised users.",
    scenario: "A fictional host contains records that should not be world-readable.",
    objectives: ["Analyse the supplied fictional evidence", "Identify the relevant security concept", "Explain the finding and its defensive significance"],
    hints: ["Focus on the security property described in the scenario.", "Consider the control or concept that addresses this issue.", "The expected answer is LEAST PRIVILEGE."],
    flag: "PF{LEAST_PRIVILEGE}",
    image: "https://images.unsplash.com/photo-1515879218367-8466d910aaa4?w=1000",
  },
  {
    id: "crypto-87",
    title: "Hash Collision Concept - Set 15",
    category: "Cryptography",
    difficulty: "Beginner",
    points: 100,
    minutes: 35,
    batch: 15,
    description: "Identify the event in which two distinct inputs produce the same hash output.",
    scenario: "A cryptography lesson compares two different inputs with matching digest values.",
    objectives: ["Analyse the supplied fictional evidence", "Identify the relevant security concept", "Explain the finding and its defensive significance"],
    hints: ["Focus on the security property described in the scenario.", "Consider the control or concept that addresses this issue.", "The expected answer is COLLISION."],
    flag: "PF{COLLISION}",
    image: "https://images.unsplash.com/photo-1515879218367-8466d910aaa4?w=1000",
  },
  {
    id: "forensics-88",
    title: "Volatile Evidence - Set 15",
    category: "Forensics",
    difficulty: "Beginner",
    points: 100,
    minutes: 35,
    batch: 15,
    description: "Identify the category of system information that may disappear when a device loses power.",
    scenario: "An incident team prioritises collecting temporary system state in a lab scenario.",
    objectives: ["Analyse the supplied fictional evidence", "Identify the relevant security concept", "Explain the finding and its defensive significance"],
    hints: ["Focus on the security property described in the scenario.", "Consider the control or concept that addresses this issue.", "The expected answer is VOLATILE DATA."],
    flag: "PF{VOLATILE_DATA}",
    image: "https://images.unsplash.com/photo-1515879218367-8466d910aaa4?w=1000",
  },
  {
    id: "network-89",
    title: "Encrypted Web Transport - Set 15",
    category: "Networking",
    difficulty: "Intermediate",
    points: 200,
    minutes: 50,
    batch: 15,
    description: "Identify the protocol used to protect HTTP communication with TLS.",
    scenario: "A training site requires encrypted browser communication.",
    objectives: ["Analyse the supplied fictional evidence", "Identify the relevant security concept", "Explain the finding and its defensive significance"],
    hints: ["Focus on the security property described in the scenario.", "Consider the control or concept that addresses this issue.", "The expected answer is HTTPS."],
    flag: "PF{HTTPS}",
    image: "https://images.unsplash.com/photo-1515879218367-8466d910aaa4?w=1000",
  },
  {
    id: "ai-90",
    title: "Human Oversight - Set 15",
    category: "AI Security",
    difficulty: "Intermediate",
    points: 200,
    minutes: 50,
    batch: 15,
    description: "Identify the governance control requiring a person to review consequential AI decisions.",
    scenario: "A fictional decision-support tool must not make final high-impact decisions alone.",
    objectives: ["Analyse the supplied fictional evidence", "Identify the relevant security concept", "Explain the finding and its defensive significance"],
    hints: ["Focus on the security property described in the scenario.", "Consider the control or concept that addresses this issue.", "The expected answer is HUMAN OVERSIGHT."],
    flag: "PF{HUMAN_OVERSIGHT}",
    image: "https://images.unsplash.com/photo-1515879218367-8466d910aaa4?w=1000",
  },
  {
    id: "web-91",
    title: "Session Lifecycle Review - Set 15",
    category: "Web Security",
    difficulty: "Advanced",
    points: 350,
    minutes: 70,
    batch: 15,
    description: "Identify the action that invalidates a session after a user signs out.",
    scenario: "A training application must prevent a signed-out session from remaining usable.",
    objectives: ["Analyse the supplied fictional evidence", "Identify the relevant security concept", "Explain the finding and its defensive significance"],
    hints: ["Focus on the security property described in the scenario.", "Consider the control or concept that addresses this issue.", "The expected answer is SESSION INVALIDATION."],
    flag: "PF{SESSION_INVALIDATION}",
    image: "https://images.unsplash.com/photo-1515879218367-8466d910aaa4?w=1000",
  },
  {
    id: "linux-92",
    title: "Service Inventory - Set 15",
    category: "Linux",
    difficulty: "Advanced",
    points: 350,
    minutes: 70,
    batch: 15,
    description: "Identify the system utility commonly used to inspect active services on a system using systemd.",
    scenario: "A simulated host inventory requires a list of service states.",
    objectives: ["Analyse the supplied fictional evidence", "Identify the relevant security concept", "Explain the finding and its defensive significance"],
    hints: ["Focus on the security property described in the scenario.", "Consider the control or concept that addresses this issue.", "The expected answer is SYSTEMCTL."],
    flag: "PF{SYSTEMCTL}",
    image: "https://images.unsplash.com/photo-1515879218367-8466d910aaa4?w=1000",
  },
  {
    id: "crypto-93",
    title: "Authenticated Encryption - Set 15",
    category: "AI Security",
    difficulty: "Professional",
    points: 550,
    minutes: 85,
    batch: 15,
    description: "Identify the encryption approach that provides confidentiality and integrity together.",
    scenario: "A fictional storage service needs encrypted records with tamper detection.",
    objectives: ["Analyse the supplied fictional evidence", "Identify the relevant security concept", "Explain the finding and its defensive significance"],
    hints: ["Focus on the security property described in the scenario.", "Consider the control or concept that addresses this issue.", "The expected answer is AEAD."],
    flag: "PF{AEAD}",
    image: "https://images.unsplash.com/photo-1515879218367-8466d910aaa4?w=1000",
  },
  {
    id: "forensics-94",
    title: "File Signature - Set 15",
    category: "Forensics",
    difficulty: "Professional",
    points: 550,
    minutes: 85,
    batch: 15,
    description: "Identify the byte pattern commonly used to recognise a file format independently of its extension.",
    scenario: "A forensic worksheet shows a file whose extension conflicts with its header bytes.",
    objectives: ["Analyse the supplied fictional evidence", "Identify the relevant security concept", "Explain the finding and its defensive significance"],
    hints: ["Focus on the security property described in the scenario.", "Consider the control or concept that addresses this issue.", "The expected answer is MAGIC BYTES."],
    flag: "PF{MAGIC_BYTES}",
    image: "https://images.unsplash.com/photo-1515879218367-8466d910aaa4?w=1000",
  },
];

const PROGRESS_KEY = "probeforge-ctf-progress";
const STATE_KEY = "probeforge-ctf-state-v2";
const REFRESH_INTERVAL = 2 * 24 * 60 * 60 * 1000;
const MAX_BATCH = 15;

type SavedState = {
  started: Record<string, number>;
  completionTimes?: Record<string, number>;
  batch: number;
  lastRefreshAt: number;
};

function formatTime(seconds: number) {
  const safe = Math.max(0, seconds);
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  return [hours, minutes, secs].map((part) => String(part).padStart(2, "0")).join(":");
}

export default function CtfArenaPage() {
  const router = useRouter();
  const [solved, setSolved] = useState<string[]>([]);
  const [saved, setSaved] = useState<SavedState>({
    started: {},
    batch: 1,
    lastRefreshAt: 0,
  });
  const [hydrated, setHydrated] = useState(false);
  const [now, setNow] = useState(0);
  const [mainTab, setMainTab] = useState<MainTab>("Challenges");
  const [category, setCategory] = useState("All Categories");
  const [difficulty, setDifficulty] = useState("All Levels");
  const [statusTab, setStatusTab] = useState<ChallengeStatus>("Available");
  const [leaderboardPeriod, setLeaderboardPeriod] = useState("Yearly");

  useEffect(() => {
    try {
      const oldProgress = localStorage.getItem(PROGRESS_KEY);
      if (oldProgress) {
        const parsed = JSON.parse(oldProgress);
        if (Array.isArray(parsed)) setSolved(parsed);
      }

      const newState = localStorage.getItem(STATE_KEY);
      if (newState) {
        const parsed = JSON.parse(newState) as SavedState;
        if (parsed && typeof parsed === "object") {
          setSaved({
            started: parsed.started || {},
            batch: Math.min(MAX_BATCH, Math.max(1, parsed.batch || 1)),
            lastRefreshAt: parsed.lastRefreshAt || Date.now(),
          });
        }
      }
    } catch {
      // Keep the practice environment usable if local storage is unavailable.
    }
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(solved));
    localStorage.setItem(STATE_KEY, JSON.stringify(saved));
  }, [solved, saved, hydrated]);
  useEffect(() => {
    if (!hydrated) return;

    function refreshProgress() {
      try {
        const progress = localStorage.getItem(PROGRESS_KEY);
        if (progress) {
          const parsed = JSON.parse(progress);
          if (Array.isArray(parsed)) setSolved(parsed);
        }

        const state = localStorage.getItem(STATE_KEY);
        if (state) {
          const parsed = JSON.parse(state) as SavedState;
          setSaved({
            started: parsed.started || {},
            completionTimes: parsed.completionTimes || {},
            batch: Math.min(MAX_BATCH, Math.max(1, parsed.batch || 1)),
            lastRefreshAt: parsed.lastRefreshAt || Date.now(),
          });
        }
      } catch {
        // Keep the current Arena state if browser storage is unavailable.
      }
    }

    window.addEventListener("focus", refreshProgress);
    window.addEventListener("pageshow", refreshProgress);
    document.addEventListener("visibilitychange", refreshProgress);

    return () => {
      window.removeEventListener("focus", refreshProgress);
      window.removeEventListener("pageshow", refreshProgress);
      document.removeEventListener("visibilitychange", refreshProgress);
    };
  }, [hydrated]);


  useEffect(() => {
    const timer = window.setInterval(() => {
      const timestamp = Date.now();
      setNow(timestamp);
      setSaved((current) => {
        if (timestamp - current.lastRefreshAt < REFRESH_INTERVAL) return current;
        return {
          ...current,
          batch: current.batch >= MAX_BATCH ? 1 : current.batch + 1,
          lastRefreshAt: timestamp,
        };
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const unlockedChallenges = useMemo(
    () => challenges.filter(
      (item) => item.batch === saved.batch || solved.includes(item.id),
    ),
    [saved.batch, solved],
  );

  const filtered = unlockedChallenges.filter((item) => {
    const categoryMatch = category === "All Categories" || item.category === category;
    const difficultyMatch = difficulty === "All Levels" || item.difficulty === difficulty;
    const started = Boolean(saved.started[item.id]);
    const completed = solved.includes(item.id);

    const statusMatch =
      statusTab === "Available" ? !started && !completed :
      statusTab === "In Progress" ? started && !completed :
      completed;

    return categoryMatch && difficultyMatch && statusMatch;
  });


  const score = challenges
    .filter((item) => solved.includes(item.id))
    .reduce((total, item) => total + item.points, 0);

  const nextRefresh = Math.max(0, REFRESH_INTERVAL - (now - saved.lastRefreshAt));
  const availableCount = unlockedChallenges.filter(
    (item) => !saved.started[item.id] && !solved.includes(item.id),
  ).length;
  const inProgressCount = unlockedChallenges.filter(
    (item) => saved.started[item.id] && !solved.includes(item.id),
  ).length;
  const completedCount = unlockedChallenges.filter((item) => solved.includes(item.id)).length;

  const levelCounts = difficulties.map((level) => ({
    level,
    count: unlockedChallenges.filter((item) => item.difficulty === level).length,
  }));

  function selectChallenge(item: Challenge) {
    router.push(`/ctf-arena/challenge/${item.id}`);
  }


  const sampleLeaderboard = [
    { name: "Practice Champion", daily: 450, weekly: 1250, monthly: 1980, yearly: 2450, all: 8450 },
    { name: "CyberLearner", daily: 320, weekly: 980, monthly: 1540, yearly: 1980, all: 7200 },
    { name: "PacketPilot", daily: 250, weekly: 760, monthly: 1320, yearly: 1720, all: 6350 },
    { name: "RootExplorer", daily: 180, weekly: 540, monthly: 980, yearly: 1410, all: 5100 },
    { name: "ByteHunter", daily: 120, weekly: 400, monthly: 750, yearly: 1190, all: 4300 },
  ];
  const periodKey = leaderboardPeriod.toLowerCase() === "all-time" ? "all" : leaderboardPeriod.toLowerCase() as "daily" | "weekly" | "monthly" | "yearly" | "all";
  const leaderboard = [...sampleLeaderboard].sort((a, b) => b[periodKey] - a[periodKey]);

  return (
    <div className="mx-auto max-w-[1500px] space-y-7">
      <header className="relative overflow-hidden rounded-3xl border border-blue-400/15 bg-[#0B1428] p-7 md:p-9">
        <div
          className="absolute inset-0 opacity-20"
          style={{
            backgroundImage:
              "radial-gradient(circle at 80% 20%, #2563eb 0, transparent 35%), radial-gradient(circle at 15% 90%, #7c3aed 0, transparent 30%)",
          }}
        />
        <div className="relative">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-blue-300">
            PROBEFORGE / PRACTICE ENVIRONMENT
          </p>
          <div className="mt-3 flex flex-wrap items-end justify-between gap-5">
            <div>
              <h1 className="text-3xl font-bold text-white md:text-4xl">CTF Arena</h1>
              <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-400">
                Build practical security skills through structured challenges, progressive hints and timed exercises.
              </p>
            </div>
            <div className="rounded-xl border border-blue-400/20 bg-blue-500/10 px-4 py-3">
              <p className="text-[10px] uppercase tracking-wider text-blue-200">Active challenge set</p>
              <p className="mt-1 text-xl font-bold text-white">Set {saved.batch}</p>
            </div>
          </div>
        </div>
      </header>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          ["Available", availableCount, "text-blue-300"],
          ["In Progress", inProgressCount, "text-amber-300"],
          ["Completed", completedCount, "text-emerald-300"],
          ["XP Earned", score, "text-violet-300"],
        ].map(([label, value, color]) => (
          <div key={String(label)} className="rounded-2xl border border-white/10 bg-[#10182A] p-5">
            <p className="text-xs text-slate-500">{label}</p>
            <p className={`mt-2 text-2xl font-bold ${color}`}>{value}</p>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap gap-2 border-b border-white/10 pb-4">
        {(["Challenges", "Leaderboard"] as MainTab[]).map((tab) => (
          <button
            key={tab}
            onClick={() => setMainTab(tab)}
            className={`rounded-xl px-5 py-3 text-sm font-semibold transition ${
              mainTab === tab
                ? "bg-blue-600 text-white"
                : "border border-white/10 bg-[#10182A] text-slate-400 hover:text-white"
            }`}
          >
            {tab === "Leaderboard" ? "Leaderboard & Rankings" : "Challenge Arena"}
          </button>
        ))}
      </div>

      {mainTab === "Challenges" ? (
        <>
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-sm font-semibold text-white">Challenge categories</h2>
              <p className="text-xs text-slate-500">Choose a category to explore its challenges</p>
            </div>
            <div className="flex flex-wrap gap-2">
              {categories.map((item) => (
                <button
                  key={item}
                  onClick={() => setCategory(item)}
                  className={`rounded-xl border px-4 py-2.5 text-xs font-semibold transition ${
                    category === item
                      ? "border-blue-400/50 bg-blue-500/15 text-blue-200"
                      : "border-white/10 bg-[#10182A] text-slate-400 hover:border-white/20 hover:text-white"
                  }`}
                >
                  {item}
                </button>
              ))}
            </div>
          </section>

          <section className="space-y-3">
            <h2 className="text-sm font-semibold text-white">Difficulty levels</h2>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {levelCounts.map(({ level, count }) => (
                <button
                  key={level}
                  onClick={() => setDifficulty(difficulty === level ? "All Levels" : level)}
                  className={`rounded-2xl border p-4 text-left transition ${
                    difficulty === level
                      ? "border-violet-400/50 bg-violet-500/10"
                      : "border-white/10 bg-[#10182A] hover:border-white/20"
                  }`}
                >
                  <p className="font-semibold text-white">{level}</p>
                  <p className="mt-1 text-xs text-slate-500">{count} challenges unlocked</p>
                </button>
              ))}
            </div>
          </section>

          <section className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_390px]">
            <div className="min-w-0 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold text-white">Challenge catalogue</h2>
                  <p className="mt-1 text-xs text-slate-500">
                    Completed challenges move to your Completed history. New challenges do not appear immediately after solving.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {(["Available", "In Progress", "Completed"] as ChallengeStatus[]).map((tab) => (
                    <button
                      key={tab}
                      onClick={() => setStatusTab(tab)}
                      className={`rounded-lg px-3 py-2 text-xs font-semibold ${
                        statusTab === tab
                          ? "bg-blue-600 text-white"
                          : "border border-white/10 bg-[#10182A] text-slate-400"
                      }`}
                    >
                      {tab}
                    </button>
                  ))}
                </div>
              </div>

              {filtered.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-white/15 bg-[#10182A] p-8 text-center">
                  <p className="text-sm font-semibold text-white">No challenges in this view</p>
                  <p className="mt-2 text-xs leading-5 text-slate-500">
                    Try another category, difficulty or progress tab. Unfinished challenges remain available when a new batch unlocks.
                  </p>
                </div>
              ) : (
                <div className="grid gap-4 md:grid-cols-2">
                  {filtered.map((item) => {
                    const isStarted = Boolean(saved.started[item.id]);
                    const isCompleted = solved.includes(item.id);
                    return (
                      <button
                        key={item.id}
                        onClick={() => selectChallenge(item)}
                        className={`group overflow-hidden rounded-2xl border text-left transition ${
                          false
                            ? "border-blue-400/60 ring-1 ring-blue-400/20"
                            : "border-white/10 hover:border-white/25"
                        } bg-[#10182A]`}
                      >
                        <div className="relative h-40 overflow-hidden bg-slate-900">
                          <img
                            src={item.image}
                            alt=""
                            className="h-full w-full object-cover opacity-65 transition duration-300 group-hover:scale-105 group-hover:opacity-85"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-[#10182A] via-[#10182A]/20 to-transparent" />
                          <span className="absolute left-4 top-4 rounded-lg border border-white/15 bg-black/40 px-2.5 py-1 text-[10px] font-semibold text-white backdrop-blur">
                            {item.category}
                          </span>
                          <span className="absolute bottom-4 left-4 text-xs font-semibold text-blue-200">
                            {item.difficulty}
                          </span>
                          <span className="absolute bottom-4 right-4 text-xs font-bold text-white">
                            {item.points} XP
                          </span>
                        </div>
                        <div className="p-4">
                          <div className="flex items-center justify-between gap-3">
                            <h3 className="font-semibold text-white">{item.title}</h3>
                            <span className={`text-[10px] ${
                              isCompleted ? "text-emerald-300" : isStarted ? "text-amber-300" : "text-slate-500"
                            }`}>
                              {isCompleted ? "Completed" : isStarted ? "In Progress" : "Available"}
                            </span>
                          </div>
                          <p className="mt-2 line-clamp-2 text-xs leading-5 text-slate-400">{item.description}</p>
                          <div className="mt-4 flex items-center justify-between text-[10px] text-slate-500">
                            <span>{item.minutes} minute limit</span>
                            <span>Open workspace →</span>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <aside className="space-y-4"><div className="rounded-2xl border border-white/10 bg-[#10182A] p-5">
                <h3 className="text-sm font-semibold text-white">Next scheduled refresh</h3>
                <p className="mt-2 font-mono text-xl font-bold text-blue-300">
                  {formatTime(Math.floor(nextRefresh / 1000))}
                </p>
                <p className="mt-2 text-[10px] leading-5 text-slate-500">
                  A new challenge set is scheduled every 48 hours. Completed challenges remain in your history; unfinished challenges rotate out until their set returns.
                </p>
              </div>
            </aside>
          </section>
        </>
      ) : (
        <section className="space-y-5">
          <div className="rounded-2xl border border-blue-400/15 bg-[#10182A] p-6">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-blue-300">Competition rankings</p>
            <h2 className="mt-2 text-2xl font-bold text-white">CTF Leaderboard</h2>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-400">
              Track challenge points across daily, weekly, monthly, yearly and all-time competitions. The yearly board represents the current calendar year's competition.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {["Daily", "Weekly", "Monthly", "Yearly", "All-time"].map((period) => (
              <button
                key={period}
                onClick={() => setLeaderboardPeriod(period)}
                className={`rounded-xl px-4 py-3 text-xs font-semibold ${
                  leaderboardPeriod === period
                    ? "bg-blue-600 text-white"
                    : "border border-white/10 bg-[#10182A] text-slate-400 hover:text-white"
                }`}
              >
                {period}
              </button>
            ))}
          </div>

          <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#10182A]">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 p-5">
              <div>
                <h3 className="font-semibold text-white">{leaderboardPeriod} rankings</h3>
                <p className="mt-1 text-xs text-slate-500">Sample leaderboard preview</p>
              </div>
              <span className="rounded-lg border border-amber-400/20 bg-amber-400/10 px-3 py-2 text-[10px] font-semibold text-amber-200">
                Illustrative data
              </span>
            </div>

            <div className="grid grid-cols-[55px_minmax(0,1fr)_100px] gap-3 border-b border-white/10 px-5 py-3 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              <span>Rank</span>
              <span>Player</span>
              <span className="text-right">XP</span>
            </div>

            {leaderboard.map((player, index) => (
              <div
                key={player.name}
                className="grid grid-cols-[55px_minmax(0,1fr)_100px] items-center gap-3 border-b border-white/5 px-5 py-4 last:border-0"
              >
                <span className={`font-bold ${index === 0 ? "text-amber-300" : "text-slate-500"}`}>
                  #{index + 1}
                </span>
                <span className="text-sm font-medium text-white">{player.name}</span>
                <span className="text-right font-mono text-sm font-semibold text-blue-300">
                  {player[periodKey].toLocaleString()} XP
                </span>
              </div>
            ))}
          </div>

          <div className="rounded-2xl border border-violet-400/15 bg-violet-500/[0.05] p-5">
            <h3 className="text-sm font-semibold text-white">Your local progress</h3>
            <p className="mt-2 text-2xl font-bold text-violet-300">{score.toLocaleString()} XP</p>
            <p className="mt-2 text-xs leading-5 text-slate-400">
              Your score is calculated from challenges completed in this browser. It is not yet submitted to a shared competition leaderboard.
            </p>
          </div>

          <div className="rounded-2xl border border-white/10 bg-[#10182A] p-5">
            <h3 className="text-sm font-semibold text-white">Yearly championship</h3>
            <p className="mt-2 text-xs leading-6 text-slate-400">
              The planned yearly competition will rank XP earned during the calendar year, archive the final standings at year end and recognise the annual champion. Account-based rankings and archived results require the PROBEFORGE backend.
            </p>
          </div>
        </section>
      )}

      <p className="text-[10px] leading-5 text-slate-600">
        PROBEFORGE CTF Arena is currently a local practice prototype. Progress is stored in this browser. Global competition, account-based history, trusted server timers and verified leaderboard rankings require the backend.
      </p>
    </div>
  );
}



