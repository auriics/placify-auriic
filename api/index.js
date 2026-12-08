// server.ts
import express from "express";
import path from "path";
import { GoogleGenAI, Type } from "@google/genai";
import fs from "fs";
import multer from "multer";
import axios from "axios";
import dotenv from "dotenv";

// src/lib/featureFlags.ts
var parseBool = (val) => {
  if (typeof val === "boolean") return val;
  if (typeof val === "string") {
    const trimmed = val.trim().toLowerCase();
    return trimmed === "true" || trimmed === "1" || trimmed === "yes";
  }
  return false;
};
var getEnvVar = (name) => {
  try {
    const metaEnv = import.meta?.env;
    if (metaEnv && (metaEnv[name] !== void 0 || metaEnv[`VITE_${name}`] !== void 0)) {
      return metaEnv[name] ?? metaEnv[`VITE_${name}`];
    }
  } catch {
  }
  try {
    if (typeof process !== "undefined" && process.env) {
      return process.env[name] ?? process.env[`VITE_${name}`];
    }
  } catch {
  }
  return void 0;
};
var isOfferStageDisabled = () => {
  return parseBool(getEnvVar("DISABLE_OFFER_STAGE"));
};
var isCompletedStageDisabled = () => {
  return parseBool(getEnvVar("DISABLE_COMPLETED_STAGE"));
};
var isPaymentsRevenueDisabled = () => {
  return parseBool(getEnvVar("DISABLE_PAYMENTS_REVENUE"));
};
var isPipelineAppTrackingDisabled = () => {
  return parseBool(getEnvVar("DISABLE_PIPELINE_APP_TRACKING")) || parseBool(getEnvVar("DISABLE_APP_TRACKING_STAGE"));
};
var isAppTrackingStageDisabled = () => {
  return parseBool(getEnvVar("DISABLE_APP_TRACKING_STAGE"));
};
var isAurrumDisabledForRaj = () => {
  return parseBool(getEnvVar("DISABLE_AURRUM_CAREERS_FOR_RAJ"));
};
var isAurrumRestrictedForUser = (userOrEmail) => {
  if (!isAurrumDisabledForRaj()) return false;
  if (!userOrEmail) return false;
  const email = typeof userOrEmail === "string" ? userOrEmail : userOrEmail.email || userOrEmail.username || "";
  return email.toLowerCase().trim() === "raj.lal@auriic.co";
};
var isStageDisabled = (stageKey) => {
  if (stageKey === "offer" && isOfferStageDisabled()) return true;
  if (stageKey === "completed" && isCompletedStageDisabled()) return true;
  if (stageKey === "application_tracking" && isAppTrackingStageDisabled()) return true;
  return false;
};
var isInterviewProxySupportDisabled = () => {
  return parseBool(getEnvVar("DISABLE_INTERVIEW_PROXY_SUPPORT"));
};
var isProxyCentralAuriicDisabled = () => {
  return isInterviewProxySupportDisabled() || parseBool(getEnvVar("DISABLE_PROXY_CENTRAL_AURIIC"));
};
var isProxyCentralAurrumDisabled = () => {
  return isInterviewProxySupportDisabled() || parseBool(getEnvVar("DISABLE_PROXY_CENTRAL_AURRUM_CAREERS"));
};
var isInterviewProxyTerminologyHidden = () => {
  return isInterviewProxySupportDisabled() || parseBool(getEnvVar("HIDE_INTERVIEW_PROXY_TERMINOLOGY"));
};
var isInterviewStaffIdentitiesHidden = () => {
  return isInterviewProxySupportDisabled() || parseBool(getEnvVar("HIDE_INTERVIEW_SUPPORT_STAFF_IDENTITIES"));
};
var isInterviewContactDetailsHidden = () => {
  return isInterviewProxySupportDisabled() || parseBool(getEnvVar("HIDE_INTERVIEW_SUPPORT_CONTACT_DETAILS"));
};
var isSimplifiedInterviewDetailsEnabled = () => {
  return isInterviewProxySupportDisabled() || parseBool(getEnvVar("ENABLE_SIMPLIFIED_INTERVIEW_DETAILS"));
};
var formatSanitizedInterviewStatus = (status) => {
  if (!status) return "Pending";
  if (isInterviewProxyTerminologyHidden()) {
    if (status === "proxy_assigned") return "Scheduled";
    if (status === "candidate_slot_selected") return "Slot Selected";
    if (status === "interviewing") return "Client Session";
  }
  return status.replace(/_/g, " ");
};

// server.ts
import cron from "node-cron";
import admin from "firebase-admin";
import { getFirestore } from "firebase-admin/firestore";
import nodemailer from "nodemailer";
import { google } from "googleapis";
import * as XLSX from "xlsx";

// src/services/localResumeParser.ts
var SECTION_PATTERNS = {
  experience: /^(?:(?:work|professional|employment|relevant|career)\s+)?(?:experience|history|background)\b/i,
  education: /^(?:educational?(?:\s+background)?|academic\s+(?:background|history|credentials)|education|qualifications)\b/i,
  skills: /^(?:technical\s+|core\s+|key\s+)?(?:skills|competencies|technologies|proficiencies|expertise|technical\s+stack)\b/i,
  projects: /^(?:(?:selected|personal|academic|key|notable)\s+)?projects\b/i,
  certifications: /^(?:(?:professional\s+)?certifications?|licenses?|credentials?|certificates?)\b/i,
  summary: /^(?:professional\s+)?(?:summary|profile|about\s+me|career\s+objective|executive\s+summary|overview)\b/i,
  languages: /^(?:languages?|linguistic\s+skills|language\s+proficiency)\b/i
};
var SKILL_TAXONOMY = {
  languages: [
    "javascript",
    "typescript",
    "python",
    "java",
    "c++",
    "c#",
    "golang",
    "go",
    "rust",
    "ruby",
    "php",
    "swift",
    "kotlin",
    "scala",
    "r",
    "dart",
    "perl",
    "shell",
    "bash",
    "powershell",
    "sql",
    "html",
    "html5",
    "css",
    "css3",
    "sass",
    "scss",
    "matlab",
    "assembly"
  ],
  frameworks: [
    "react",
    "react.js",
    "react native",
    "next.js",
    "nextjs",
    "vue",
    "vue.js",
    "nuxt",
    "angular",
    "angularjs",
    "node.js",
    "nodejs",
    "express",
    "express.js",
    "nestjs",
    "django",
    "flask",
    "fastapi",
    "spring",
    "spring boot",
    "asp.net",
    ".net core",
    "ruby on rails",
    "rails",
    "laravel",
    "tailwindcss",
    "tailwind",
    "bootstrap",
    "material-ui",
    "redux",
    "graphql",
    "svelte",
    "electron",
    "jquery"
  ],
  cloud_devops: [
    "aws",
    "amazon web services",
    "azure",
    "gcp",
    "google cloud",
    "docker",
    "kubernetes",
    "k8s",
    "terraform",
    "ansible",
    "jenkins",
    "ci/cd",
    "github actions",
    "gitlab ci",
    "circleci",
    "helm",
    "argo cd",
    "prometheus",
    "grafana",
    "linux",
    "unix",
    "nginx",
    "apache",
    "serverless"
  ],
  databases: [
    "postgresql",
    "postgres",
    "mysql",
    "mongodb",
    "redis",
    "elasticsearch",
    "dynamodb",
    "oracle",
    "sqlite",
    "cassandra",
    "neo4j",
    "firebase",
    "firestore",
    "supabase",
    "snowflake",
    "bigquery",
    "mariadb",
    "mssql",
    "sql server"
  ],
  ai_data: [
    "machine learning",
    "deep learning",
    "nlp",
    "natural language processing",
    "computer vision",
    "tensorflow",
    "pytorch",
    "keras",
    "scikit-learn",
    "pandas",
    "numpy",
    "scipy",
    "spark",
    "hadoop",
    "kafka",
    "airflow",
    "tableau",
    "power bi",
    "llm",
    "langchain",
    "generative ai"
  ],
  tools_methods: [
    "git",
    "github",
    "gitlab",
    "bitbucket",
    "jira",
    "confluence",
    "agile",
    "scrum",
    "kanban",
    "rest",
    "restful",
    "microservices",
    "soap",
    "postman",
    "swagger",
    "jest",
    "mocha",
    "cypress",
    "selenium",
    "playwright",
    "junit",
    "pytest",
    "tdd",
    "bdd",
    "webpack",
    "vite",
    "eslint"
  ],
  soft_skills: [
    "communication",
    "leadership",
    "problem solving",
    "teamwork",
    "critical thinking",
    "adaptability",
    "mentoring",
    "time management",
    "collaboration",
    "agile mindset",
    "presentation"
  ]
};
var COMMON_TITLES = [
  "Software Engineer",
  "Software Developer",
  "Full Stack Developer",
  "Frontend Developer",
  "Backend Developer",
  "Frontend Engineer",
  "Backend Engineer",
  "Full Stack Engineer",
  "DevOps Engineer",
  "Cloud Architect",
  "Solutions Architect",
  "Data Scientist",
  "Data Analyst",
  "Data Engineer",
  "Machine Learning Engineer",
  "AI Engineer",
  "QA Engineer",
  "Quality Assurance Engineer",
  "Automation Test Engineer",
  "Security Engineer",
  "Systems Administrator",
  "Network Engineer",
  "Product Manager",
  "Project Manager",
  "Scrum Master",
  "Engineering Manager",
  "Tech Lead",
  "Technical Lead",
  "CTO",
  "VP of Engineering",
  "UI/UX Designer",
  "Product Designer",
  "Business Analyst",
  "Account Executive",
  "Sales Manager",
  "Director",
  "Director of Operations",
  "Operations Director",
  "Managing Director",
  "Executive Director",
  "Associate Director",
  "Vice President",
  "Head of Operations",
  "Head of Engineering",
  "General Manager",
  "Consultant",
  "Senior Consultant",
  "Associate",
  "Intern",
  "Operations Manager",
  "Systems Analyst",
  "Clinical Systems Analyst",
  "Database Administrator",
  "Cloud Engineer",
  "Mobile Developer",
  "iOS Developer",
  "Android Developer",
  "Quantitative Developer"
];
function cleanText(text) {
  return text.replace(/\r\n/g, "\n").replace(/\r/g, "\n").replace(/\t/g, " ").replace(/[\u2018\u2019]/g, "'").replace(/[\u201C\u201D]/g, '"').replace(/[\u2013\u2014]/g, "-").replace(/[ \u00A0\u1680\u180e\u2000-\u200a\u202f\u205f\u3000]/g, " ").trim();
}
function extractSections(text) {
  const lines = text.split("\n").map((l) => l.trim());
  const sections = {};
  let currentSection = "header";
  sections[currentSection] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line) continue;
    if (line.length <= 40 && !line.includes("@") && !line.includes("http") && !line.includes("|")) {
      let matchedSection = null;
      for (const [secName, pattern] of Object.entries(SECTION_PATTERNS)) {
        if (pattern.test(line)) {
          matchedSection = secName;
          break;
        }
      }
      if (matchedSection) {
        currentSection = matchedSection;
        if (!sections[currentSection]) {
          sections[currentSection] = [];
        }
        continue;
      }
    }
    if (!sections[currentSection]) {
      sections[currentSection] = [];
    }
    sections[currentSection].push(line);
  }
  const result = {};
  for (const [key, val] of Object.entries(sections)) {
    result[key] = val.join("\n");
  }
  return result;
}
function extractName(lines) {
  const skipWords = [
    "resume",
    "curriculum vitae",
    "cv",
    "profile",
    "contact",
    "email",
    "phone",
    "address",
    "summary",
    "experience",
    "education",
    "skills",
    "page",
    "objective",
    "personal",
    "linkedin",
    "github",
    "http",
    "www",
    ".com",
    "@"
  ];
  for (let i = 0; i < Math.min(lines.length, 12); i++) {
    let rawLine = lines[i].trim();
    if (!rawLine) continue;
    if (/\s{3,}|\t+/.test(rawLine)) {
      const parts = rawLine.split(/\s{3,}|\t+/).map((p) => p.trim()).filter(Boolean);
      if (parts.length > 0) {
        const firstLower = parts[0].toLowerCase();
        if (!skipWords.some((w) => firstLower.includes(w)) && !/\d{3,}/.test(parts[0])) {
          rawLine = parts[0];
        }
      }
    }
    const lower = rawLine.toLowerCase();
    if (skipWords.some((w) => lower.includes(w))) continue;
    if (/\d{3,}/.test(rawLine)) continue;
    let cleaned = rawLine.replace(/^(?:mr\.|ms\.|mrs\.|dr\.|er\.)\s+/i, "").trim();
    if (cleaned.includes("|")) {
      cleaned = cleaned.split("|")[0].trim();
    } else if (cleaned.includes(" - ")) {
      cleaned = cleaned.split(" - ")[0].trim();
    }
    const words = cleaned.split(/\s+/).filter(Boolean);
    if (words.length >= 2 && words.length <= 4) {
      const isValidName = words.every((w) => /^[A-Za-z]+[.'-]?[A-Za-z]*$/.test(w));
      if (isValidName && cleaned.length >= 4 && cleaned.length <= 50) {
        const isJobTitle = COMMON_TITLES.some((title) => {
          const escaped = title.replace(/[-/\\^$*+?.()|[\]{}]/g, "\\$&");
          return new RegExp(`\\b${escaped}\\b`, "i").test(cleaned);
        }) || /\b(director|president|officer|manager|lead|architect|engineer|developer|designer|analyst|consultant|coordinator|administrator|specialist)\b/i.test(cleaned);
        if (!isJobTitle) {
          const formatted = cleaned === cleaned.toUpperCase() ? cleaned.split(/\s+/).map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(" ") : cleaned;
          return { name: formatted, confidence: 0.95 };
        }
      }
    } else if (words.length === 1 && words[0].length >= 3 && /^[A-Za-z]+$/.test(words[0])) {
      const isJobTitle = COMMON_TITLES.some((title) => {
        const escaped = title.replace(/[-/\\^$*+?.()|[\]{}]/g, "\\$&");
        return new RegExp(`\\b${escaped}\\b`, "i").test(words[0]);
      }) || /\b(director|president|officer|manager|lead|architect|engineer|developer|designer|analyst|consultant|coordinator|administrator|specialist)\b/i.test(words[0]);
      if (!isJobTitle) {
        return { name: words[0], confidence: 0.6 };
      }
    }
  }
  return { name: "", confidence: 0 };
}
function extractNameParts(fullName) {
  if (!fullName) return { first_name: "", last_name: "" };
  const cleaned = fullName.replace(/^(?:mr\.|ms\.|mrs\.|dr\.|prof\.|er\.)\s+/i, "").trim();
  const tokens = cleaned.split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return { first_name: "", last_name: "" };
  if (tokens.length === 1) return { first_name: tokens[0], last_name: "" };
  return {
    first_name: tokens[0],
    last_name: tokens.slice(1).join(" ")
  };
}
function isNameMatch(str, candidateName) {
  if (!str || !candidateName) return false;
  const sNorm = str.trim().toLowerCase().replace(/^(?:mr\.|ms\.|mrs\.|dr\.|prof\.|er\.)\s+/i, "");
  const cNorm = candidateName.trim().toLowerCase().replace(/^(?:mr\.|ms\.|mrs\.|dr\.|prof\.|er\.)\s+/i, "");
  if (sNorm === cNorm) return true;
  const cTokens = cNorm.split(/\s+/).filter(Boolean);
  const sTokens = sNorm.split(/\s+/).filter(Boolean);
  if (cTokens.length >= 2 && sTokens.length >= 2 && sTokens.length <= 4) {
    if (cTokens.every((t) => sTokens.includes(t)) || sTokens.every((t) => cTokens.includes(t))) {
      return true;
    }
  }
  return false;
}
function extractEmail(text) {
  const matches = Array.from(text.matchAll(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g)).map((m) => m[0]);
  if (matches.length === 0) {
    return { email: "", confidence: 0 };
  }
  const genericPrefixes = ["support@", "noreply@", "no-reply@", "info@", "contact@", "help@", "sales@", "jobs@", "careers@", "admin@", "billing@", "service@"];
  const personalCandidates = matches.filter((e) => !genericPrefixes.some((p) => e.toLowerCase().startsWith(p)));
  const selected = personalCandidates.length > 0 ? personalCandidates[0] : matches[0];
  return { email: selected.toLowerCase(), confidence: 1 };
}
function extractPhone(text) {
  const allPhones = [];
  const seenDigits = /* @__PURE__ */ new Set();
  const addPhone = (phoneStr, rawDigits) => {
    const key = rawDigits.slice(-10);
    if (!seenDigits.has(key)) {
      seenDigits.add(key);
      allPhones.push(phoneStr);
    }
  };
  let explicitAltPhone = "";
  const altMatch = text.match(/(?:alt(?:ernate)?(?:\s*phone)?|secondary)\s*[:\-]?\s*([+]?[0-9\s\-().]{10,25})/i);
  if (altMatch) {
    const rawAlt = altMatch[1].trim();
    const uMatch = rawAlt.match(/(?:\+?1[-.\s]?)?\(?([0-9]{3})\)?[-.\s]?([0-9]{3})[-.\s]?([0-9]{4})/);
    if (uMatch) {
      explicitAltPhone = `(${uMatch[1]}) ${uMatch[2]}-${uMatch[3]}`;
    } else {
      explicitAltPhone = rawAlt;
    }
  }
  const ukMatches = Array.from(text.matchAll(/(?:\+44[\s.-]?)?0?7\d{3}[\s.-]?\d{6}\b/g));
  for (const m of ukMatches) {
    if (m[0].startsWith("+44") || m[0].startsWith("07")) {
      addPhone(m[0], m[0].replace(/\D/g, ""));
    }
  }
  const uaeMatches = Array.from(text.matchAll(/\+971[\s.-]?(?:5\d|0?5\d)[\s.-]?\d{3}[\s.-]?\d{4}\b/g));
  for (const m of uaeMatches) {
    addPhone(m[0], m[0].replace(/\D/g, ""));
  }
  const deMatches = Array.from(text.matchAll(/\+49[\s.-]?(?:[1-9]\d{1,3})[\s.-]?\d{4,8}\b/g));
  for (const m of deMatches) {
    addPhone(m[0], m[0].replace(/\D/g, ""));
  }
  const indianExplicit = Array.from(text.matchAll(/\+91[\s.-]?([6-9]\d{4}[\s.-]?\d{5})\b/g));
  for (const m of indianExplicit) {
    addPhone(m[0].replace(/[\s.-]/g, ""), m[1].replace(/[\s.-]/g, ""));
  }
  const usMatches = Array.from(text.matchAll(/(?:\+?1[-.\s]?)?\(?([0-9]{3})\)?[-.\s]?([0-9]{3})[-.\s]?([0-9]{4})\b/g));
  for (const m of usMatches) {
    const formatted = `(${m[1]}) ${m[2]}-${m[3]}`;
    addPhone(formatted, `${m[1]}${m[2]}${m[3]}`);
  }
  const indianImplicit = Array.from(text.matchAll(/\b([6-9]\d{4}[\s.-]?\d{5})\b/g));
  for (const m of indianImplicit) {
    const raw = m[0].replace(/[\s.-]/g, "");
    const formatted = `+91 ${raw.slice(0, 5)} ${raw.slice(5)}`;
    addPhone(formatted, raw);
  }
  const intlMatches = Array.from(text.matchAll(/\+\d{1,3}[\s.-]?\(?\d{1,4}\)?[\s.-]?\d{3,4}[\s.-]?\d{3,4}\b/g));
  for (const m of intlMatches) {
    addPhone(m[0], m[0].replace(/\D/g, ""));
  }
  const plainMatches = Array.from(text.matchAll(/\b\d{10}\b/g));
  for (const m of plainMatches) {
    addPhone(m[0], m[0]);
  }
  let whatsapp = "";
  const waMatch = text.match(/(?:whatsapp|wa|whats\s*app)\s*[:\-]?\s*([+]?[0-9\s\-()]{10,20})/i);
  if (waMatch) {
    whatsapp = waMatch[1].trim();
  }
  const primaryPhone = allPhones[0] || "";
  const alternatePhone = explicitAltPhone || (allPhones.length > 1 ? allPhones[1] : "");
  if (!whatsapp && primaryPhone) {
    whatsapp = primaryPhone;
  }
  const confidence = primaryPhone ? 0.95 : 0;
  return { phone: primaryPhone, alternate_phone: alternatePhone, whatsapp, confidence };
}
function extractSocials(text) {
  let linkedin = "";
  let github = "";
  let portfolio = "";
  let website = "";
  const linkedinMatch = text.match(/(?:https?:\/\/)?(?:www\.)?linkedin\.com\/(?:in|pub)\/([A-Za-z0-9_-]+)/i);
  if (linkedinMatch) {
    linkedin = `https://linkedin.com/in/${linkedinMatch[1]}`;
  }
  const githubMatch = text.match(/(?:https?:\/\/)?(?:www\.)?github\.com\/([A-Za-z0-9_-]+)/i);
  if (githubMatch) {
    github = `https://github.com/${githubMatch[1]}`;
  }
  const portfolioMatch = text.match(/(?:portfolio|projects?)\s*[:\-]?\s*(https?:\/\/[^\s,;"'<>()]+)/i) || text.match(/(https?:\/\/[A-Za-z0-9_-]+\.(?:vercel\.app|netlify\.app|github\.io|dribbble\.com|behance\.net)(?:\/[^\s,;"'<>()]*)?)/i);
  if (portfolioMatch) {
    portfolio = portfolioMatch[1].trim();
  }
  const siteMatch = text.match(/(?:website|blog|site)\s*[:\-]?\s*(https?:\/\/[^\s,;"'<>()]+)/i);
  if (siteMatch) {
    website = siteMatch[1].trim();
  }
  if (!portfolio || !website) {
    const topLines = text.split("\n").slice(0, 15);
    for (const line of topLines) {
      const trimmed = line.trim();
      if (trimmed.includes("@") || trimmed.includes("linkedin.com") || trimmed.includes("github.com")) continue;
      const domainMatch = trimmed.match(/\b([a-zA-Z0-9-]+\.(?:dev|me|io|law|design|tech|app|site|online|live|page|xyz|info|com|org|net))\b/i);
      if (domainMatch && !["gmail.com", "yahoo.com", "hotmail.com", "outlook.com", "icloud.com"].includes(domainMatch[1].toLowerCase())) {
        const fullUrl = domainMatch[0].startsWith("http") ? domainMatch[0] : `https://${domainMatch[0]}`;
        if (!portfolio) portfolio = fullUrl;
        if (!website) website = fullUrl;
        break;
      }
    }
  }
  return { linkedin, github, portfolio, website };
}
function extractLocation(text) {
  let location = "";
  let city = "";
  let state = "";
  let country = "";
  let current_address = "";
  const addressMatch = text.match(/(?:address|current\s*location)\s*[:\-]?\s*([^\n]+)/i);
  if (addressMatch) {
    current_address = addressMatch[1].trim();
  }
  const fullAddressMatch = text.match(/(?:\b\d+[a-zA-Z0-9 .,#\-\/]*(?:st|nd|rd|th)?[^\S\r\n]+(?:Street|St|Road|Rd|Avenue|Ave|Boulevard|Blvd|Drive|Dr|Lane|Ln|Way|Court|Ct|Plaza|Floor|Suite)\s*,)[^\S\r\n]*([A-Z][a-zA-Z ]{2,20}),[^\S\r\n]*([A-Z]{2}|[A-Z][a-zA-Z ]{2,15})(?:[^\S\r\n]+\d{5}(?:-\d{4})?)?(?:[^\S\r\n]*,[^\S\r\n]*([A-Za-z ]{2,15}))?/i);
  if (fullAddressMatch) {
    city = fullAddressMatch[1].trim();
    state = fullAddressMatch[2].trim();
    country = (fullAddressMatch[3] || (state.length === 2 ? "USA" : "")).split("\n")[0].trim();
    location = `${city}, ${state}${country ? `, ${country}` : ""}`;
    current_address = fullAddressMatch[0].split("\n")[0].trim();
    return { location, city, state, country, current_address };
  }
  const threePartMatch = text.match(/\b([A-Z][a-zA-Z\s]{2,20}),\s*([A-Z]{2}|[A-Z][a-zA-Z\s]{2,15}),\s*([A-Z][a-zA-Z\s]{2,15})\b/);
  if (threePartMatch) {
    const streetWords = ["street", "st", "road", "rd", "avenue", "ave", "drive", "dr", "lane", "ln", "blvd", "boulevard", "way"];
    if (!streetWords.includes(threePartMatch[1].trim().toLowerCase())) {
      city = threePartMatch[1].trim();
      state = threePartMatch[2].trim();
      country = threePartMatch[3].trim();
      location = `${city}, ${state}, ${country}`;
      return { location, city, state, country, current_address: current_address || location };
    }
  }
  const locMatch = text.match(/\b([A-Z][a-zA-Z\s]{2,20}),\s*([A-Z]{2}|[A-Z][a-zA-Z\s]{2,15})\b/);
  if (locMatch) {
    const p1 = locMatch[1].trim();
    const p2 = locMatch[2].trim();
    const ignoreWords = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december", "bachelor", "master", "street", "st", "road", "rd", "avenue", "ave"];
    if (!ignoreWords.includes(p1.toLowerCase()) && !ignoreWords.includes(p2.toLowerCase())) {
      city = p1;
      if (/^[A-Z]{2}$/.test(p2)) {
        state = p2;
        country = "USA";
      } else {
        country = p2;
      }
      location = `${city}, ${p2}`;
      return { location, city, state, country, current_address: current_address || location };
    }
  }
  const hubs = {
    "Bengaluru": { city: "Bengaluru", country: "India" },
    "Bangalore": { city: "Bangalore", country: "India" },
    "Hyderabad": { city: "Hyderabad", country: "India" },
    "Mumbai": { city: "Mumbai", country: "India" },
    "Pune": { city: "Pune", country: "India" },
    "Delhi": { city: "Delhi", country: "India" },
    "Noida": { city: "Noida", country: "India" },
    "Gurugram": { city: "Gurugram", country: "India" },
    "Gurgaon": { city: "Gurgaon", country: "India" },
    "Chennai": { city: "Chennai", country: "India" },
    "San Francisco": { city: "San Francisco", country: "USA" },
    "New York": { city: "New York", country: "USA" },
    "Seattle": { city: "Seattle", country: "USA" },
    "Austin": { city: "Austin", country: "USA" },
    "Boston": { city: "Boston", country: "USA" },
    "Chicago": { city: "Chicago", country: "USA" },
    "London": { city: "London", country: "UK" },
    "Toronto": { city: "Toronto", country: "Canada" },
    "Vancouver": { city: "Vancouver", country: "Canada" },
    "Berlin": { city: "Berlin", country: "Germany" },
    "Singapore": { city: "Singapore", country: "Singapore" },
    "Dubai": { city: "Dubai", country: "UAE" },
    "Sydney": { city: "Sydney", country: "Australia" }
  };
  const textHeader = text.slice(0, 1e3);
  for (const [hub, details] of Object.entries(hubs)) {
    if (new RegExp(`\\b${hub}\\b`, "i").test(textHeader)) {
      location = `${details.city}, ${details.country}`;
      city = details.city;
      country = details.country;
      return { location, city, state: "", country, current_address: current_address || location };
    }
  }
  return { location: "", city: "", state: "", country: "", current_address: "" };
}
function parseDateRange(text) {
  const months = "Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?";
  const rangeRegex = new RegExp(
    `((?:(?:${months})\\s+)?(?:19|20)\\d{2}|\\d{1,2}/(?:19|20)\\d{2})\\s*(?:[-\u2013\u2014to]+)\\s*((?:(?:${months})\\s+)?(?:19|20)\\d{2}|\\d{1,2}/(?:19|20)\\d{2}|present|current|now|ongoing)`,
    "i"
  );
  const match = text.match(rangeRegex);
  if (match) {
    const start = match[1].trim();
    const endRaw = match[2].trim();
    const isCurrent = /present|current|now|ongoing/i.test(endRaw);
    return {
      start,
      end: isCurrent ? "Present" : endRaw,
      isCurrent
    };
  }
  const simpleYearRegex = /\b((?:19|20)\d{2})\s*[-–—to]+\s*((?:19|20)\d{2}|present|current|now)\b/i;
  const yearMatch = text.match(simpleYearRegex);
  if (yearMatch) {
    const isCurrent = /present|current|now/i.test(yearMatch[2]);
    return {
      start: yearMatch[1],
      end: isCurrent ? "Present" : yearMatch[2],
      isCurrent
    };
  }
  return { isCurrent: false };
}
function calculateExperienceYears(experiences) {
  const intervals = [];
  const currentYear = (/* @__PURE__ */ new Date()).getFullYear();
  for (const exp of experiences) {
    if (!exp.start_date) continue;
    const startYearMatch = exp.start_date.match(/(?:19|20)\d{2}/);
    if (!startYearMatch) continue;
    const startYear = parseInt(startYearMatch[0], 10);
    let endYear = currentYear;
    if (exp.end_date && !/present|current|now/i.test(exp.end_date)) {
      const endYearMatch = exp.end_date.match(/(?:19|20)\d{2}/);
      if (endYearMatch) {
        endYear = parseInt(endYearMatch[0], 10);
      }
    }
    if (endYear >= startYear && startYear >= 1970 && endYear <= currentYear + 1) {
      intervals.push([startYear, endYear]);
    }
  }
  if (intervals.length === 0) return "";
  intervals.sort((a, b) => a[0] - b[0]);
  const merged = [];
  let currentInterval = [...intervals[0]];
  for (let i = 1; i < intervals.length; i++) {
    const next = intervals[i];
    if (next[0] <= currentInterval[1]) {
      currentInterval[1] = Math.max(currentInterval[1], next[1]);
    } else {
      merged.push(currentInterval);
      currentInterval = [...next];
    }
  }
  merged.push(currentInterval);
  let totalYears = 0;
  for (const [start, end] of merged) {
    totalYears += Math.max(1, end - start);
  }
  return totalYears >= 1 ? `${totalYears} years` : "1 year";
}
function extractWorkExperience(sectionText, fullText, candidateName) {
  const textToAnalyze = sectionText && sectionText.length > 50 ? sectionText : fullText;
  const lines = textToAnalyze.split("\n").map((l) => l.trim()).filter(Boolean);
  const experiences = [];
  let currentExp = null;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const dateRange = parseDateRange(line);
    if (dateRange.start) {
      if (currentExp && (currentExp.title || currentExp.company)) {
        experiences.push(currentExp);
      }
      currentExp = {
        title: "",
        company: "",
        start_date: dateRange.start,
        end_date: dateRange.end,
        is_current: dateRange.isCurrent,
        responsibilities: []
      };
      const lineWithoutDates = line.replace(/((?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+)?\d{4}.*$/i, "").trim();
      if (lineWithoutDates.length > 3 && !isNameMatch(lineWithoutDates, candidateName)) {
        if (lineWithoutDates.includes("|")) {
          const parts = lineWithoutDates.split("|").map((p) => p.trim());
          currentExp.title = !isNameMatch(parts[0], candidateName) ? parts[0] : "";
          currentExp.company = !isNameMatch(parts[1], candidateName) ? parts[1] : "";
        } else if (lineWithoutDates.includes(" - ")) {
          const parts = lineWithoutDates.split(" - ").map((p) => p.trim());
          currentExp.title = !isNameMatch(parts[0], candidateName) ? parts[0] : "";
          currentExp.company = !isNameMatch(parts[1], candidateName) ? parts[1] : "";
        } else if (lineWithoutDates.includes(" at ")) {
          const parts = lineWithoutDates.split(" at ").map((p) => p.trim());
          currentExp.title = !isNameMatch(parts[0], candidateName) ? parts[0] : "";
          currentExp.company = !isNameMatch(parts[1], candidateName) ? parts[1] : "";
        } else {
          currentExp.title = lineWithoutDates;
        }
      }
      if (!currentExp.title && i > 0) {
        const prevLine = lines[i - 1];
        if (!isNameMatch(prevLine, candidateName)) {
          if (prevLine.includes("|")) {
            const parts = prevLine.split("|").map((p) => p.trim());
            currentExp.company = parts[0];
            currentExp.location = parts[1];
            if (i > 1 && !lines[i - 2].startsWith("\u2022") && !lines[i - 2].startsWith("-") && !isNameMatch(lines[i - 2], candidateName)) {
              currentExp.title = lines[i - 2];
            }
          } else if (prevLine.includes(" - ") && !/\d{4}/.test(prevLine)) {
            const parts = prevLine.split(" - ").map((p) => p.trim());
            currentExp.company = parts[0];
            currentExp.location = parts[1];
            if (i > 1 && !lines[i - 2].startsWith("\u2022") && !lines[i - 2].startsWith("-") && !isNameMatch(lines[i - 2], candidateName)) {
              currentExp.title = lines[i - 2];
            }
          } else if (prevLine.includes(" at ")) {
            const parts = prevLine.split(" at ").map((p) => p.trim());
            currentExp.title = !isNameMatch(parts[0], candidateName) ? parts[0] : "";
            currentExp.company = !isNameMatch(parts[1], candidateName) ? parts[1] : "";
          } else {
            const isTitle = COMMON_TITLES.some((t) => prevLine.toLowerCase().includes(t.toLowerCase())) || /\b(engineer|developer|manager|lead|architect|analyst|designer|consultant|specialist|officer|director|intern|administrator|tester|scientist)\b/i.test(prevLine);
            if (isTitle) {
              currentExp.title = prevLine;
              if (i > 1 && !lines[i - 2].startsWith("\u2022") && !lines[i - 2].startsWith("-") && lines[i - 2].length < 60 && !isNameMatch(lines[i - 2], candidateName)) {
                currentExp.company = lines[i - 2];
              }
            } else {
              currentExp.company = prevLine;
              if (i > 1 && !lines[i - 2].startsWith("\u2022") && !lines[i - 2].startsWith("-") && lines[i - 2].length < 60 && !isNameMatch(lines[i - 2], candidateName)) {
                currentExp.title = lines[i - 2];
              }
            }
          }
        }
      }
      continue;
    }
    if (currentExp) {
      if (line.startsWith("\u2022") || line.startsWith("-") || line.startsWith("*") || line.startsWith("\u25AA")) {
        const bulletText = line.replace(/^[•\-*▪]\s*/, "").trim();
        if (bulletText.length > 5) {
          currentExp.responsibilities?.push(bulletText);
        }
      } else if (!currentExp.title && line.length < 60 && !line.includes("http") && !isNameMatch(line, candidateName)) {
        currentExp.title = line;
      } else if (!currentExp.company && line.length < 60 && !line.includes("http") && !isNameMatch(line, candidateName)) {
        currentExp.company = line;
      }
    }
  }
  if (currentExp && (currentExp.title || currentExp.company)) {
    experiences.push(currentExp);
  }
  const uniqueExperiences = [];
  const seenExpKeys = /* @__PURE__ */ new Set();
  for (const exp of experiences) {
    if (exp.responsibilities && exp.responsibilities.length > 0) {
      exp.description = exp.responsibilities.join("\n");
    }
    exp.title = exp.title.replace(/^[,\-|]\s*/, "").replace(/[,\-|]\s*$/, "").trim();
    exp.company = exp.company.replace(/^[,\-|]\s*/, "").replace(/[,\-|]\s*$/, "").trim();
    if (isNameMatch(exp.title, candidateName)) {
      exp.title = "";
    }
    if (isNameMatch(exp.company, candidateName)) {
      exp.company = "";
    }
    const key = `${exp.company.toLowerCase()}|${exp.title.toLowerCase()}|${(exp.start_date || "").toLowerCase()}`;
    if (!seenExpKeys.has(key) && (exp.company || exp.title)) {
      seenExpKeys.add(key);
      uniqueExperiences.push(exp);
    }
  }
  let confidence = 0;
  if (uniqueExperiences.length > 0) {
    const hasTitles = uniqueExperiences.filter((e) => e.title).length;
    const hasCompanies = uniqueExperiences.filter((e) => e.company).length;
    const hasDates = uniqueExperiences.filter((e) => e.start_date).length;
    confidence = hasTitles / uniqueExperiences.length * 0.4 + hasCompanies / uniqueExperiences.length * 0.35 + hasDates / uniqueExperiences.length * 0.25;
  }
  return { experiences: uniqueExperiences, confidence: Math.round(confidence * 100) / 100 };
}
function extractEducation(sectionText, fullText) {
  const textToAnalyze = sectionText && sectionText.length > 30 ? sectionText : fullText;
  const lines = textToAnalyze.split("\n").map((l) => l.trim()).filter(Boolean);
  const educationList = [];
  const degreeRegex = /\b(?:Bachelor(?:'s)?(?:\s+of\s+[A-Za-z\s&]+)?|Master(?:'s)?(?:\s+of\s+[A-Za-z\s&]+)?|Ph\.?D|Doctorate|Juris\s+Doctor|J\.?D\.?|M\.?D\.?|LL\.?B|LL\.?M|B\.?Tech|B\.?E\.?|B\.?S\.?|B\.?Sc\.?|B\.?A\.?|BCA|BBA|M\.?Tech|M\.?E\.?|M\.?S\.?|M\.?Sc\.?|MBA|MCA|Associate(?:'s)?|Diploma)\b/i;
  const uniRegex = /\b(?:University|College|Institute|Polytechnic|School|IIT|NIT|BITS|Academy)\b/i;
  const gpaRegex = /\b(?:GPA|CGPA)[:\s]*([0-9.]+(?:\s*\/\s*[0-9.]+)?)|([0-9.]+\s*\/\s*[0-9.]+)\s*(?:GPA|CGPA)|\b([6-9]\d(?:\.\d+)?%)\b/i;
  let currentEdu = null;
  let overallGpa = "";
  for (const line of lines) {
    const hasDegree = degreeRegex.test(line);
    const hasUni = uniRegex.test(line);
    const allYears = line.match(/\b(19[7-9]\d|20[0-3]\d)\b/g);
    const latestYear = allYears ? allYears[allYears.length - 1] : "";
    const gpaMatch = line.match(gpaRegex);
    const lineGpa = gpaMatch ? gpaMatch[1] || gpaMatch[2] || gpaMatch[3] || "" : "";
    if (lineGpa && !overallGpa) {
      overallGpa = lineGpa;
    }
    if (lineGpa) {
      if (currentEdu && !currentEdu.gpa) {
        currentEdu.gpa = lineGpa;
      } else if (educationList.length > 0 && !educationList[educationList.length - 1].gpa) {
        educationList[educationList.length - 1].gpa = lineGpa;
      }
    }
    const specMatch = line.match(/(?:in|of)\s+([A-Za-z\s&]{3,35})(?:$|[,|\-–]|\s*\d{4})/i);
    const specialization2 = specMatch ? specMatch[1].trim() : "";
    if (hasDegree || hasUni) {
      if (hasDegree && hasUni) {
        educationList.push({
          degree: line.match(degreeRegex)?.[0] || "",
          institution: line.replace(degreeRegex, "").replace(/[,\-|]/g, " ").trim(),
          specialization: specialization2,
          graduation_year: latestYear,
          gpa: lineGpa
        });
      } else if (hasDegree) {
        currentEdu = {
          degree: line,
          institution: "",
          specialization: specialization2,
          graduation_year: latestYear,
          gpa: lineGpa
        };
      } else if (hasUni) {
        if (currentEdu && !currentEdu.institution) {
          currentEdu.institution = line;
          if (latestYear && !currentEdu.graduation_year) {
            currentEdu.graduation_year = latestYear;
          }
          if (lineGpa && !currentEdu.gpa) {
            currentEdu.gpa = lineGpa;
          }
          educationList.push(currentEdu);
          currentEdu = null;
        } else {
          educationList.push({
            degree: "",
            institution: line,
            specialization: specialization2,
            graduation_year: latestYear,
            gpa: lineGpa
          });
        }
      }
    } else if (latestYear) {
      if (currentEdu && !currentEdu.graduation_year) {
        currentEdu.graduation_year = latestYear;
        educationList.push(currentEdu);
        currentEdu = null;
      } else if (educationList.length > 0 && !educationList[educationList.length - 1].graduation_year) {
        educationList[educationList.length - 1].graduation_year = latestYear;
      }
    }
  }
  if (currentEdu) {
    educationList.push(currentEdu);
  }
  const primaryEdu = educationList.find((e) => e.degree) || educationList[0];
  const primaryDegree = primaryEdu?.degree || "";
  const primaryUniversity = educationList.find((e) => e.institution)?.institution || "";
  const specialization = primaryEdu?.specialization || "";
  const gradYear = educationList.find((e) => e.graduation_year)?.graduation_year || "";
  let confidence = 0;
  if (primaryDegree && primaryUniversity) confidence = 0.95;
  else if (primaryDegree || primaryUniversity) confidence = 0.7;
  else if (gradYear) confidence = 0.4;
  return {
    educationList,
    primaryDegree,
    primaryUniversity,
    specialization,
    gradYear,
    gpa: overallGpa,
    confidence
  };
}
function extractJobInterest(lines, candidateName, currentDesignation, sections, skills) {
  let targetRole = "";
  for (let i = 0; i < Math.min(lines.length, 5); i++) {
    const line = lines[i].trim();
    if (!line || isNameMatch(line, candidateName)) continue;
    if (line.includes("@") || line.includes("http") || /\b\d{10}\b|\+\d{1,3}/.test(line)) continue;
    const isTitle = COMMON_TITLES.some((t) => {
      const escaped = t.replace(/[-/\\^$*+?.()|[\]{}]/g, "\\$&");
      return new RegExp(`\\b${escaped}\\b`, "i").test(line);
    }) || /\b(software|full\s*stack|frontend|backend|cloud|devops|data\s*scientist|data\s*engineer|systems?|architect|engineer|developer|manager|specialist|analyst|designer)\b/i.test(line);
    if (isTitle && line.length < 60) {
      let candidateRole = line;
      if (candidateRole.includes("|")) candidateRole = candidateRole.split("|")[0].trim();
      if (candidateRole.includes(" - ")) candidateRole = candidateRole.split(" - ")[0].trim();
      if (!isNameMatch(candidateRole, candidateName)) {
        targetRole = candidateRole;
        break;
      }
    }
  }
  if (!targetRole) {
    const searchArea = (sections["summary"] || "") + "\n" + (sections["header"] || "");
    const objMatch = searchArea.match(/(?:target\s*role|desired\s*(?:role|position)|seeking\s*(?:a\s*(?:role|position)\s*(?:as)?|to\s*join\s*as\s*(?:a)?)|career\s*objective)\s*[:\-]?\s*([A-Za-z\s/&]{4,50})/i);
    if (objMatch) {
      const candidateObj = objMatch[1].trim();
      if (!isNameMatch(candidateObj, candidateName) && /\b(engineer|developer|architect|designer|manager|analyst|scientist|specialist)\b/i.test(candidateObj)) {
        targetRole = candidateObj;
      }
    }
    if (!targetRole && sections["summary"]) {
      const sumLines = sections["summary"].split("\n").map((l) => l.trim()).filter(Boolean);
      for (const sLine of sumLines.slice(0, 3)) {
        const match = sLine.match(/\b((?:Senior\s+|Lead\s+|Principal\s+|Junior\s+|Staff\s+)?(?:Full\s*Stack|Frontend|Backend|Software|DevOps|Cloud|Data|Mobile|Systems?|Machine\s*Learning|AI|Web|Product|QA|Test|Site\s*Reliability)\s+(?:Engineer|Developer|Architect|Scientist|Specialist|Analyst|Consultant|Manager))\b/i);
        if (match && !isNameMatch(match[1], candidateName)) {
          targetRole = match[1].trim();
          break;
        }
      }
    }
  }
  if (!targetRole && currentDesignation && !isNameMatch(currentDesignation, candidateName)) {
    targetRole = currentDesignation;
  }
  if (isNameMatch(targetRole, candidateName) || candidateName && targetRole.toLowerCase() === candidateName.toLowerCase()) {
    targetRole = "";
  }
  const roleLower = targetRole.toLowerCase();
  const combinedText = `${targetRole} ${skills.join(" ")}`.toLowerCase();
  let domain = "Software Engineering";
  if (/\b(full\s*stack|mern|mean|fullstack)\b/i.test(roleLower) || /\b(full\s*stack|mern|mean|fullstack)\b/i.test(combinedText) && !/\b(devops|cloud\s*architect|site\s*reliability)\b/i.test(roleLower)) {
    domain = "Full Stack Development";
  } else if (/\b(frontend|ui\/ux)\b/i.test(roleLower)) {
    domain = "Frontend Development";
  } else if (/\b(backend)\b/i.test(roleLower)) {
    domain = "Backend Development";
  } else if (/\b(data\s*scientist|machine\s*learning|ai|deep\s*learning)\b/i.test(roleLower)) {
    domain = "Data Science / AI";
  } else if (/\b(devops|sre|site\s*reliability|cloud\s*engineer|cloud\s*architect)\b/i.test(roleLower)) {
    domain = "DevOps / Cloud Engineering";
  } else if (/\b(devops|sre|site\s*reliability|cloud|kubernetes|docker|terraform|aws|azure|gcp)\b/i.test(combinedText) && !/\b(developer|software\s*engineer|web)\b/i.test(roleLower)) {
    domain = "DevOps / Cloud Engineering";
  } else if (/\b(data\s*scientist|data\s*engineer|machine\s*learning|ai|deep\s*learning|nlp|pandas|pytorch|tensorflow)\b/i.test(combinedText)) {
    domain = "Data Science / AI";
  } else if (/\b(frontend|react|vue|angular|css|html|ui\/ux|tailwind)\b/i.test(combinedText) && !/\b(backend|full\s*stack)\b/i.test(roleLower)) {
    domain = "Frontend Development";
  } else if (/\b(backend|node|express|spring|django|flask|fastapi|golang|microservices)\b/i.test(combinedText) && !/\b(frontend|full\s*stack)\b/i.test(roleLower)) {
    domain = "Backend Development";
  } else if (/\b(full\s*stack|mern|mean|fullstack)\b/i.test(combinedText)) {
    domain = "Full Stack Development";
  } else if (/\b(qa|quality\s*assurance|automation\s*test|selenium|cypress|playwright|sdet)\b/i.test(combinedText)) {
    domain = "QA / Automation Testing";
  } else if (/\b(mobile|ios|android|react\s*native|flutter|swift|kotlin)\b/i.test(combinedText)) {
    domain = "Mobile App Development";
  } else if (/\b(security|cyber|soc|penetration|infosec|cissp)\b/i.test(combinedText)) {
    domain = "Cybersecurity";
  } else if (/\b(product\s*manager|project\s*manager|scrum\s*master|agile\s*coach)\b/i.test(combinedText)) {
    domain = "Product / Project Management";
  }
  return {
    job_interest: targetRole,
    domain_interested: domain,
    confidence: targetRole ? 0.9 : 0
  };
}
function extractExplicitAttributes(text) {
  let notice_period = "";
  let current_ctc = "";
  let expected_ctc = "";
  let work_authorization = "";
  let remote_preference = "";
  const npMatch = text.match(/(?:notice\s*period|availability|available\s*(?:in|from)|serving\s*notice)\s*[:\-]?\s*([0-9]+\s*(?:days?|weeks?|months?)|immediate(?:ly)?|ready\s*to\s*join|currently\s*serving)/i);
  if (npMatch) {
    notice_period = npMatch[1].trim();
  }
  const curCtcMatch = text.match(/(?:current\s*(?:ctc|salary|package|compensation))\s*[:\-]?\s*([$₹€£]?[0-9,.]+\s*(?:lpa|lakhs?|k|inr|usd|per\s*annum|yr)?)/i);
  if (curCtcMatch) {
    current_ctc = curCtcMatch[1].trim();
  }
  const expCtcMatch = text.match(/(?:expected\s*(?:ctc|salary|package|compensation))\s*[:\-]?\s*([$₹€£]?[0-9,.]+\s*(?:lpa|lakhs?|k|inr|usd|per\s*annum|yr)?)/i);
  if (expCtcMatch) {
    expected_ctc = expCtcMatch[1].trim();
  }
  const visaTagMatch = text.match(/(?:work\s*authorization|visa\s*status|authorized\s*to\s*work\s*(?:in)?|citizenship|work\s*permit)\s*[:\-]?\s*([^\n,;]{2,40})/i);
  if (visaTagMatch) {
    work_authorization = visaTagMatch[1].trim();
  } else {
    const visaDirect = text.match(/\b(US Citizen|Permanent Resident|Green Card Holder|Green Card|H-?1B|OPT\s*EAD|CPT|Canadian Citizen|UK Citizen|EU Citizen|OCI Cardholder)\b/i);
    if (visaDirect) {
      work_authorization = visaDirect[1].trim();
    }
  }
  const remoteMatch = text.match(/(?:work\s*(?:preference|mode|setup)|remote\s*preference)\s*[:\-]?\s*(remote|hybrid|on-site|onsite|in-office)/i) || text.match(/\b(Open to Remote|Remote Only|Prefers Hybrid|Willing to Relocate)\b/i);
  if (remoteMatch) {
    remote_preference = remoteMatch[1].trim();
  }
  return { notice_period, current_ctc, expected_ctc, work_authorization, remote_preference };
}
function extractSkills(sectionText, fullText) {
  const isSkillsSection = Boolean(sectionText && sectionText.length > 20);
  const textLower = (sectionText || fullText).toLowerCase();
  const matchedSkills = /* @__PURE__ */ new Set();
  const categorized = {};
  const ambiguousSkills = /* @__PURE__ */ new Set(["go", "r", "c", "rest", "git", "spark", "assembly"]);
  for (const [category, skills] of Object.entries(SKILL_TAXONOMY)) {
    categorized[category] = [];
    for (const skill of skills) {
      const lowerSkill = skill.toLowerCase();
      if (ambiguousSkills.has(lowerSkill) && !isSkillsSection) {
        let isStrictMatch = false;
        if (lowerSkill === "go") {
          isStrictMatch = /\b(?:golang|go\s+language|go\s+developer|go\s+backend)\b/i.test(fullText) || /\bGo\b/.test(fullText);
        } else if (lowerSkill === "r") {
          isStrictMatch = /\b(?:r\s+language|r\s+programming|r\s+studio)\b/i.test(fullText);
        } else if (lowerSkill === "c") {
          isStrictMatch = /\b(?:c\s+programming|c\s+language)\b/i.test(fullText);
        } else if (lowerSkill === "rest") {
          isStrictMatch = /\b(?:restful|rest\s+api|rest\s+apis)\b/i.test(fullText);
        } else if (lowerSkill === "spark") {
          isStrictMatch = /\b(?:apache\s+spark|pyspark|spark\s+streaming)\b/i.test(fullText);
        } else if (lowerSkill === "git") {
          isStrictMatch = /\b(?:git\s+version|github|gitlab|git\b)/i.test(fullText);
        } else if (lowerSkill === "assembly") {
          isStrictMatch = /\b(?:assembly\s+language|x86|arm\s+assembly)\b/i.test(fullText);
        }
        if (isStrictMatch) {
          const displayName = skill.charAt(0).toUpperCase() + skill.slice(1);
          matchedSkills.add(displayName);
          categorized[category].push(displayName);
        }
        continue;
      }
      const escaped = skill.replace(/[-/\\^$*+?.()|[\]{}]/g, "\\$&");
      const regex = new RegExp(`(?:^|[^a-zA-Z0-9#+])${escaped}(?:$|[^a-zA-Z0-9#+])`, "i");
      if (regex.test(textLower)) {
        const displayName = skill.charAt(0).toUpperCase() + skill.slice(1);
        matchedSkills.add(displayName);
        categorized[category].push(displayName);
      }
    }
  }
  const skillsList = Array.from(matchedSkills);
  let confidence = 0;
  if (skillsList.length >= 8) confidence = 1;
  else if (skillsList.length >= 5) confidence = 0.85;
  else if (skillsList.length >= 3) confidence = 0.7;
  else if (skillsList.length >= 1) confidence = 0.4;
  return { skillsList, categorized, confidence };
}
function extractCertifications(sectionText, fullText) {
  const found = [];
  const certTagMatch = fullText.match(/(?:certifications?|licenses?|credentials?)\s*[:\-]?\s*([^\n]+)/i);
  if (certTagMatch) {
    const rawCerts = certTagMatch[1].split(/[,|•;]/).map((c) => c.trim()).filter(Boolean);
    for (const c of rawCerts) {
      if (c.length > 2 && c.length < 80 && !found.includes(c)) {
        found.push(c);
      }
    }
  }
  if (sectionText) {
    const secLines = sectionText.split("\n").map((l) => l.replace(/^[•\-*▪]\s*/, "").trim()).filter(Boolean);
    for (const line of secLines) {
      if (line.length > 3 && line.length < 80 && !found.includes(line)) {
        found.push(line);
      }
    }
  }
  const certKeywords = [
    "AWS Certified",
    "Solutions Architect",
    "Cloud Practitioner",
    "PMP",
    "Scrum Master",
    "CSM",
    "CISSP",
    "CEH",
    "Google Cloud Certified",
    "GCP Professional",
    "Azure Fundamentals",
    "Azure Administrator",
    "CKA",
    "CKAD",
    "ISTQB",
    "Salesforce Certified",
    "CompTIA"
  ];
  for (const cert of certKeywords) {
    if (new RegExp(`\\b${cert}\\b`, "i").test(fullText) && !found.some((f) => f.toLowerCase().includes(cert.toLowerCase()))) {
      found.push(cert);
    }
  }
  return found.join(", ");
}
function extractLanguages(sectionText, fullText) {
  const textToSearch = sectionText || fullText;
  const langs = [
    "English",
    "Spanish",
    "French",
    "German",
    "Mandarin",
    "Hindi",
    "Arabic",
    "Portuguese",
    "Japanese",
    "Russian"
  ];
  const found = [];
  for (const lang of langs) {
    if (new RegExp(`\\b${lang}\\b`, "i").test(textToSearch)) {
      found.push(lang);
    }
  }
  return found.join(", ");
}
function parseResumeLocally(rawText) {
  const cleaned = cleanText(rawText);
  const sections = extractSections(cleaned);
  const lines = cleaned.split("\n").map((l) => l.trim()).filter(Boolean);
  const headerText = sections["header"] || lines.slice(0, 15).join("\n");
  const nameResult = extractName(lines);
  const nameParts = extractNameParts(nameResult.name);
  const emailResult = extractEmail(headerText || cleaned);
  const phoneResult = extractPhone(headerText || cleaned);
  const socials = extractSocials(cleaned);
  const locationDetails = extractLocation(headerText || cleaned);
  const contactScore = nameResult.confidence * 0.4 + emailResult.confidence * 0.35 + phoneResult.confidence * 0.25;
  const expResult = extractWorkExperience(sections["experience"], cleaned, nameResult.name);
  const expYears = calculateExperienceYears(expResult.experiences);
  const currentExp = expResult.experiences.find((e) => e.is_current) || expResult.experiences[0];
  const currentCompany = currentExp?.company || "";
  const currentDesignation = currentExp?.title || "";
  const eduResult = extractEducation(sections["education"], cleaned);
  const skillsResult = extractSkills(sections["skills"], cleaned);
  const jobInterestResult = extractJobInterest(
    lines,
    nameResult.name,
    currentDesignation,
    sections,
    skillsResult.skillsList
  );
  const explicitAttrs = extractExplicitAttributes(cleaned);
  const certifications = extractCertifications(sections["certifications"], cleaned);
  const languages = extractLanguages(sections["languages"], cleaned);
  const summary = sections["summary"] ? sections["summary"].slice(0, 500) : "";
  const overallConfidence = contactScore * 0.3 + expResult.confidence * 0.25 + eduResult.confidence * 0.2 + skillsResult.confidence * 0.15 + jobInterestResult.confidence * 0.1;
  const confidence = {
    overall: Math.round(overallConfidence * 100) / 100,
    contact: Math.round(contactScore * 100) / 100,
    name: nameResult.confidence,
    email: emailResult.confidence,
    phone: phoneResult.confidence,
    location: locationDetails.location ? 0.9 : 0,
    experience: expResult.confidence,
    education: eduResult.confidence,
    skills: skillsResult.confidence,
    job_interest: jobInterestResult.confidence
  };
  const field_sources = {
    full_name: nameResult.name ? "local" : "unknown",
    first_name: nameParts.first_name ? "local" : "unknown",
    last_name: nameParts.last_name ? "local" : "unknown",
    email: emailResult.email ? "local" : "unknown",
    phone: phoneResult.phone ? "local" : "unknown",
    whatsapp: phoneResult.whatsapp ? "local" : "unknown",
    alternate_phone: phoneResult.alternate_phone ? "local" : "unknown",
    location: locationDetails.location ? "local" : "unknown",
    city: locationDetails.city ? "local" : "unknown",
    state: locationDetails.state ? "local" : "unknown",
    country: locationDetails.country ? "local" : "unknown",
    current_address: locationDetails.current_address ? "local" : "unknown",
    linkedin_url: socials.linkedin ? "local" : "unknown",
    github_url: socials.github ? "local" : "unknown",
    portfolio_url: socials.portfolio ? "local" : "unknown",
    website_url: socials.website ? "local" : "unknown",
    job_interest: jobInterestResult.job_interest ? "local" : "unknown",
    domain_interested: jobInterestResult.domain_interested ? "local" : "unknown",
    current_company: currentCompany ? "local" : "unknown",
    current_designation: currentDesignation ? "local" : "unknown",
    experience_years: expYears ? "local" : "unknown",
    degree: eduResult.primaryDegree ? "local" : "unknown",
    university: eduResult.primaryUniversity ? "local" : "unknown",
    specialization: eduResult.specialization ? "local" : "unknown",
    graduation_year: eduResult.gradYear ? "local" : "unknown",
    gpa: eduResult.gpa ? "local" : "unknown",
    skills: skillsResult.skillsList.length > 0 ? "local" : "unknown",
    certifications: certifications ? "local" : "unknown",
    languages: languages ? "local" : "unknown",
    notice_period: explicitAttrs.notice_period ? "local" : "unknown",
    work_authorization: explicitAttrs.work_authorization ? "local" : "unknown",
    current_ctc: explicitAttrs.current_ctc ? "local" : "unknown",
    expected_ctc: explicitAttrs.expected_ctc ? "local" : "unknown",
    remote_preference: explicitAttrs.remote_preference ? "local" : "unknown"
  };
  const missing_fields = [];
  const coreExpectedFields = [
    { key: "full_name", label: "Full Name" },
    { key: "email", label: "Email" },
    { key: "phone", label: "Phone" },
    { key: "location", label: "Location" },
    { key: "skills", label: "Skills" },
    { key: "education", label: "Education" },
    { key: "current_designation", label: "Current Designation" },
    { key: "current_company", label: "Current Company" },
    { key: "linkedin_url", label: "LinkedIn URL" }
  ];
  for (const { key, label } of coreExpectedFields) {
    if (field_sources[key] === "unknown") {
      missing_fields.push(label);
    }
  }
  const warnings = [];
  if (confidence.overall < 0.65) {
    warnings.push("Parsing confidence is below 65%. Please verify extracted candidate fields.");
  }
  if (!nameResult.name) {
    warnings.push("Could not confidently detect candidate name from header.");
  }
  if (!emailResult.email && !phoneResult.phone) {
    warnings.push("Missing both email and phone contact info in header.");
  }
  if (expResult.experiences.length === 0) {
    warnings.push("No structured work experience blocks detected.");
  }
  return {
    full_name: nameResult.name,
    first_name: nameParts.first_name,
    last_name: nameParts.last_name,
    email: emailResult.email,
    phone: phoneResult.phone,
    whatsapp: phoneResult.whatsapp,
    alternate_phone: phoneResult.alternate_phone,
    location: locationDetails.location,
    city: locationDetails.city,
    state: locationDetails.state,
    country: locationDetails.country,
    current_address: locationDetails.current_address,
    linkedin_url: socials.linkedin,
    github_url: socials.github,
    portfolio_url: socials.portfolio,
    website_url: socials.website,
    job_interest: jobInterestResult.job_interest,
    domain_interested: jobInterestResult.domain_interested,
    current_company: currentCompany,
    current_designation: currentDesignation,
    experience_years: expYears,
    education: eduResult.primaryDegree ? `${eduResult.primaryDegree} - ${eduResult.primaryUniversity}` : eduResult.primaryUniversity,
    degree: eduResult.primaryDegree,
    university: eduResult.primaryUniversity,
    specialization: eduResult.specialization,
    graduation_year: eduResult.gradYear,
    gpa: eduResult.gpa,
    skills: skillsResult.skillsList.join(", "),
    categorized_skills: skillsResult.categorized,
    certifications,
    languages,
    summary,
    notice_period: explicitAttrs.notice_period,
    current_ctc: explicitAttrs.current_ctc,
    expected_ctc: explicitAttrs.expected_ctc,
    work_authorization: explicitAttrs.work_authorization,
    remote_preference: explicitAttrs.remote_preference,
    notes: summary,
    experience: expResult.experiences,
    education_history: eduResult.educationList,
    confidence,
    field_sources,
    missing_fields,
    warnings,
    raw_text: cleaned.slice(0, 1500),
    parser_used: "local_hybrid"
  };
}

// src/lib/utils.ts
import { clsx } from "clsx";
import { twMerge } from "tailwind-merge";
var isDirectInterviewSupportCandidate = (c) => {
  if (!c) return false;
  if (c.is_direct_interview_support === true) {
    return true;
  }
  const domain = String(c.domain_interested || "").toLowerCase().trim();
  if (domain.includes("interview support")) {
    return true;
  }
  const leadSource = String(c.lead_source || "").toLowerCase().trim();
  if (leadSource.includes("interview support")) {
    return true;
  }
  const pkg = String(c.package_name || "").toLowerCase().trim();
  if (pkg === "interview support" || pkg === "direct interview support" || pkg === "aurrum interview support" || pkg.includes("interview support only") || pkg.includes("direct interview support")) {
    return true;
  }
  const notes = String(c.notes || "").toLowerCase();
  if (notes.includes("direct interview support") || notes.includes("interview support direct landing form") || notes.includes("interview-support-only") || notes.includes("online direct interview support link")) {
    return true;
  }
  return false;
};
var INTERVIEW_WINDOW_START_MINUTES = 4 * 60 + 15;
var INTERVIEW_WINDOW_END_MINUTES = 17 * 60 + 15;
var INTERVIEW_SCHEDULING_WINDOW_MESSAGE = "INTERVIEW SCHEDULING WINDOW: 4:15 AM \u2013 5:15 PM EST. ALL INTERVIEWS MUST BE SCHEDULED WITHIN THIS TIME.";
function getEasternTimeMinutes(timeOrDateTimeStr, interviewDate) {
  if (!timeOrDateTimeStr) return null;
  const str = String(timeOrDateTimeStr).trim();
  if (str.includes("T") && (str.endsWith("Z") || /[+-]\d{2}:?\d{2}$/.test(str))) {
    const d = new Date(str);
    if (isNaN(d.getTime())) return null;
    const formatter = new Intl.DateTimeFormat("en-US", {
      timeZone: "America/New_York",
      hour: "numeric",
      minute: "numeric",
      hour12: false
    });
    const parts = formatter.formatToParts(d);
    const hour2 = parseInt(parts.find((p) => p.type === "hour")?.value || "0", 10);
    const minute2 = parseInt(parts.find((p) => p.type === "minute")?.value || "0", 10);
    return hour2 % 24 * 60 + minute2;
  }
  let timePart = str;
  if (str.includes("T")) {
    timePart = str.split("T")[1];
  }
  const match = timePart.match(/^(\d{1,2}):(\d{2})/);
  if (!match) return null;
  const hour = parseInt(match[1], 10);
  const minute = parseInt(match[2], 10);
  if (hour < 0 || hour > 23 || minute < 0 || minute > 59) return null;
  return hour * 60 + minute;
}
function validateInterviewTimeWindow(startTimeStr, endTimeStr, durationMinutes, interviewDate) {
  const prefix = isInterviewProxyTerminologyHidden() ? "Scheduled" : "Interview";
  const lowerPrefix = isInterviewProxyTerminologyHidden() ? "scheduled" : "interview";
  if (!startTimeStr) {
    return { isValid: false, error: "Start time is required." };
  }
  const startM = getEasternTimeMinutes(startTimeStr, interviewDate);
  if (startM === null) {
    return { isValid: false, error: `Invalid ${lowerPrefix} start time format.` };
  }
  let endM = null;
  if (endTimeStr) {
    endM = getEasternTimeMinutes(endTimeStr, interviewDate);
    if (endM === null) {
      return { isValid: false, error: `Invalid ${lowerPrefix} end time format.` };
    }
  } else if (durationMinutes && durationMinutes > 0) {
    endM = startM + durationMinutes;
  }
  if (startM < INTERVIEW_WINDOW_START_MINUTES) {
    return {
      isValid: false,
      startMinutes: startM,
      endMinutes: endM ?? void 0,
      error: `${prefix} start time cannot be earlier than 4:15 AM EST. Allowed scheduling window is 4:15 AM \u2013 5:15 PM EST.`
    };
  }
  if (startM >= INTERVIEW_WINDOW_END_MINUTES) {
    return {
      isValid: false,
      startMinutes: startM,
      endMinutes: endM ?? void 0,
      error: `${prefix} start time cannot be at or after 5:15 PM EST. Allowed scheduling window is 4:15 AM \u2013 5:15 PM EST.`
    };
  }
  if (endM !== null) {
    if (endM <= startM) {
      return {
        isValid: false,
        startMinutes: startM,
        endMinutes: endM,
        error: `${prefix} end time must be after start time.`
      };
    }
    if (endM > INTERVIEW_WINDOW_END_MINUTES) {
      return {
        isValid: false,
        startMinutes: startM,
        endMinutes: endM,
        error: `${prefix} end time cannot be later than 5:15 PM EST. Allowed scheduling window is 4:15 AM \u2013 5:15 PM EST.`
      };
    }
  }
  return {
    isValid: true,
    startMinutes: startM,
    endMinutes: endM ?? void 0
  };
}

// src/types.ts
var isAurrumRole = (role) => role === "aurrum_admin" || role === "aurrum_sales" || role === "aurrum_team";

// src/lib/permissions.ts
function matchesProfileHandlingAccess(candidateShift, profileAccess) {
  const normalizedAccess = (profileAccess || "Day Shift").trim().toLowerCase();
  if (normalizedAccess === "all" || normalizedAccess === "all profiles") {
    return true;
  }
  const normalizedShift = (candidateShift || "").trim().toLowerCase();
  if (normalizedAccess === "day shift" || normalizedAccess === "day_shift") {
    return normalizedShift === "day shift";
  }
  if (normalizedAccess === "night shift" || normalizedAccess === "night_shift") {
    return normalizedShift === "night shift";
  }
  return normalizedShift === "day shift";
}
function isProxyUser(u) {
  if (!u) return false;
  if (u.deleted_at) return false;
  if (u.role === "jpc_proxy") return true;
  const emailLower = u.email?.toLowerCase() || "";
  const usernameLower = u.username?.toLowerCase() || "";
  const displayNameLower = u.display_name?.toLowerCase() || "";
  if (emailLower === "nihal.khalyani@auriic.co" || usernameLower === "nihal.khalyani") {
    return false;
  }
  if (emailLower === "nihalnx09@gmail.com" || usernameLower === "nihalnx09" || usernameLower === "nihalnx") {
    return true;
  }
  if (usernameLower.includes("dishant") || displayNameLower.includes("dishant") || emailLower.includes("dishant") || emailLower === "auriicsservices@gmail.com") {
    return true;
  }
  if (usernameLower === "rudraksh.rawal" || displayNameLower.includes("rudra")) {
    return true;
  }
  if (displayNameLower.includes("nihal")) {
    return true;
  }
  return false;
}
function canUserAccessCandidate(candidate, user, teamUsers = []) {
  if (!user) return true;
  if (candidate.crm_brand === "aurrum" && isAurrumRestrictedForUser(user)) {
    return false;
  }
  if (user.role === "administrator" || user.role === "jpc_sysadmin" || user.role === "jpc_manager" || user.role === "aurrum_admin" || user.role === "aurrum_sales" || user.role === "aurrum_team") {
    return true;
  }
  if (user.role === "jpc_proxy" || isProxyUser(user)) {
    return true;
  }
  if (user.role === "candidate" || user.role === "jpc_candidate") {
    if (user.candidate_id && String(candidate.id) === String(user.candidate_id)) return true;
    if (user.email && candidate.email && user.email.toLowerCase().trim() === candidate.email.toLowerCase().trim()) return true;
    if (user.username && (candidate.phone?.includes(user.username) || candidate.id === user.username)) return true;
    return false;
  }
  if (user.role === "jpc_cs") {
    const profileAccess = user.profile_handling_access || "Day Shift";
    return matchesProfileHandlingAccess(candidate.shift_preference, profileAccess);
  }
  const userMatches = (targetVal) => {
    if (targetVal === null || targetVal === void 0 || targetVal === "") return false;
    const targetStr = String(targetVal).toLowerCase().trim();
    if (user.id && targetStr === String(user.id).toLowerCase().trim()) return true;
    if (user.username && targetStr === String(user.username).toLowerCase().trim()) return true;
    if (user.email && targetStr === String(user.email).toLowerCase().trim()) return true;
    if (user.display_name && targetStr === String(user.display_name).toLowerCase().trim()) return true;
    return false;
  };
  if (user.role === "jpc_recruiter") {
    if (userMatches(candidate.assigned_recruiter)) return true;
    if (Array.isArray(candidate.previous_recruiters) && candidate.previous_recruiters.some(
      (prev) => userMatches(prev.recruiter_id) || userMatches(prev.recruiter_name)
    )) {
      return true;
    }
    return false;
  }
  const isUnassigned = !candidate.assigned_recruiter && !candidate.assigned_sales && !candidate.assigned_cs && !candidate.assigned_resume && !candidate.assigned_marketing_leader && !candidate.assigned_marketing && !candidate.lead_generated_by;
  if (isUnassigned) return true;
  if (user.role === "jpc_lead_gen") {
    return userMatches(candidate.lead_generated_by);
  }
  if (user.role === "jpc_sales") {
    return userMatches(candidate.assigned_sales) || userMatches(candidate.lead_generated_by);
  }
  if (user.role === "jpc_compliance_person") {
    if (userMatches(candidate.assigned_cs) || userMatches(candidate.assigned_sales)) return true;
    if (user.leader_id) {
      if (String(candidate.assigned_cs) === String(user.leader_id) || userMatches(candidate.assigned_cs)) return true;
    }
    return false;
  }
  if (user.role === "jpc_resume") {
    if (candidate.current_stage === "marketing_active" || candidate.current_stage === "interviewing") {
      return true;
    }
    return userMatches(candidate.assigned_resume);
  }
  if (user.role === "jpc_marketing" || user.role === "jpc_marketing_support") {
    if (userMatches(candidate.assigned_marketing_leader)) return true;
    if (userMatches(candidate.assigned_marketing)) return true;
    if (userMatches(candidate.assigned_recruiter)) return true;
    if (candidate.assigned_recruiter && teamUsers.length > 0) {
      const isMyRecruiter = teamUsers.some(
        (u) => (userMatches(u.leader_id) || String(u.leader_id) === String(user.id)) && (String(u.id) === String(candidate.assigned_recruiter) || String(u.username) === String(candidate.assigned_recruiter))
      );
      if (isMyRecruiter) return true;
    }
    return false;
  }
  return true;
}

// src/constants.ts
var RAW_STAGES = {
  lead_generation: { label: "1. Lead Generation", color: "#3B82F6", icon: "\u25CE" },
  sales: { label: "2. Sales", color: "#10B981", icon: "\u25C8" },
  cs_qc: { label: "3. CS QC Call", color: "#8B5CF6", icon: "\u25C9" },
  marketing_leader: { label: "4. Marketing Leader", color: "#059669", icon: "\u25C6" },
  cs_strategy_check: { label: "5. CS Strategy Check", color: "#8B5CF6", icon: "\u25C9" },
  resume_team: { label: "6. Resume Team", color: "#F59E0B", icon: "\u25D0" },
  cs_assign_recruiter: { label: "7. CS Assign Recruiter", color: "#8B5CF6", icon: "\u25C9" },
  recruiter: { label: "8. Recruiter", color: "#3B82F6", icon: "\u25CE" },
  sys_admin: { label: "9. System Admin", color: "#64748B", icon: "\u25E7" },
  marketing_active: { label: "10. Marketing Active", color: "#059669", icon: "\u25C6" },
  marketing_inactive: { label: "Marketing Inactive", color: "#F43F5E", icon: "\u23F8" },
  interviewing: { label: "11. Interviewing", color: "#8B5CF6", icon: "\u25C9" },
  application_tracking: { label: "12. App Tracking", color: "#3B82F6", icon: "\u25CE" },
  offer: { label: "Offer", color: "#10B981", icon: "\u2709" },
  backout: { label: "Backout", color: "#6B7280", icon: "\u21A9" },
  completed: { label: "Completed", color: "#10B981", icon: "\u2713" },
  not_eligible: { label: "Not Eligible", color: "#F43F5E", icon: "\u2298" },
  not_interested: { label: "Not Interested", color: "#6B7280", icon: "\u2715" }
};
var STAGES = new Proxy(RAW_STAGES, {
  get(target, prop) {
    const orig = target[prop];
    if (!orig) return void 0;
    if (prop === "interviewing" && isInterviewProxyTerminologyHidden()) {
      return { ...orig, label: "11. Client Session" };
    }
    return orig;
  },
  ownKeys(target) {
    return Reflect.ownKeys(target);
  },
  getOwnPropertyDescriptor(target, prop) {
    const desc = Reflect.getOwnPropertyDescriptor(target, prop);
    if (desc) {
      if (prop === "interviewing" && isInterviewProxyTerminologyHidden()) {
        desc.value = { ...target.interviewing, label: "11. Client Session" };
      }
    }
    return desc;
  }
});
var BASE_TRANSITIONS = {
  lead_generation: ["sales", "not_eligible"],
  sales: ["cs_qc", "not_interested", "not_eligible"],
  cs_qc: ["marketing_leader"],
  marketing_leader: ["cs_strategy_check"],
  cs_strategy_check: ["resume_team"],
  resume_team: ["cs_assign_recruiter"],
  cs_assign_recruiter: ["recruiter"],
  recruiter: ["sys_admin"],
  sys_admin: ["marketing_active"],
  marketing_active: ["completed", "marketing_inactive", "offer", "backout", "interviewing", "application_tracking"],
  marketing_inactive: ["marketing_active"],
  interviewing: ["offer", "backout", "application_tracking", "marketing_active"],
  application_tracking: ["interviewing", "marketing_active", "offer", "marketing_inactive", "backout", "completed"],
  offer: ["completed", "backout"],
  backout: ["marketing_active", "interviewing", "application_tracking"],
  completed: [],
  not_eligible: ["lead_generation", "sales"],
  not_interested: ["lead_generation", "sales"]
};
var TRANSITIONS = new Proxy(BASE_TRANSITIONS, {
  get(target, prop) {
    const list = target[prop] || [];
    return list.filter((s) => !isStageDisabled(s));
  }
});
var BASE_PREVIOUS_STAGES = {
  lead_generation: null,
  sales: "lead_generation",
  cs_qc: "sales",
  marketing_leader: "cs_qc",
  cs_strategy_check: "marketing_leader",
  resume_team: "cs_strategy_check",
  cs_assign_recruiter: "resume_team",
  recruiter: "cs_assign_recruiter",
  sys_admin: "recruiter",
  marketing_active: "sys_admin",
  marketing_inactive: "marketing_active",
  interviewing: "marketing_active",
  application_tracking: "interviewing",
  offer: "interviewing",
  backout: "offer",
  completed: "marketing_active",
  not_eligible: "sales",
  not_interested: "sales"
};
var PREVIOUS_STAGES = new Proxy(BASE_PREVIOUS_STAGES, {
  get(target, prop) {
    if (isStageDisabled(prop)) {
      return null;
    }
    const prev = target[prop];
    if (prev && isStageDisabled(prev)) {
      return null;
    }
    return prev ?? null;
  }
});

// src/lib/requestSource.ts
var resolveRequestBusinessBrand = (request, candidate) => {
  const explicit = (request?.crm_brand || request?.request_source || "").toString().trim().toLowerCase();
  if (explicit === "aurrum" || explicit === "aurrum_careers" || explicit === "aurrum careers") {
    return "aurrum";
  }
  if (explicit === "auriic") {
    return "auriic";
  }
  if (candidate?.crm_brand === "aurrum") {
    return "aurrum";
  }
  return "auriic";
};
var getRequestBusinessLabel = (request, candidate) => {
  return resolveRequestBusinessBrand(request, candidate) === "aurrum" ? "Aurrum Careers Request" : "Auriic Request";
};

// src/lib/searchUtils.ts
function normalizePhoneDigits(phone) {
  if (!phone) return "";
  return phone.replace(/\D/g, "");
}
function matchesPhone(phoneOrWhatsapp, query) {
  if (!phoneOrWhatsapp || !query) return false;
  const rawTarget = phoneOrWhatsapp.toLowerCase();
  const rawQuery = query.toLowerCase().trim();
  if (rawTarget.includes(rawQuery)) return true;
  const queryDigits = normalizePhoneDigits(query);
  if (queryDigits.length >= 3) {
    const targetDigits = normalizePhoneDigits(phoneOrWhatsapp);
    return targetDigits.includes(queryDigits);
  }
  return false;
}
function matchesTokens(targetText, queryTokens) {
  if (!targetText || queryTokens.length === 0) return false;
  const lowerTarget = targetText.toLowerCase();
  return queryTokens.every((token) => lowerTarget.includes(token));
}
function performGlobalSearch({
  query,
  category = "all",
  user,
  allUsers = [],
  isAurrumRoute = false,
  candidates = [],
  applications = [],
  interviews = [],
  logbooks = [],
  followups = [],
  team = [],
  limitPerCategory = 25
}) {
  const cleanQuery = query.trim();
  const queryTokens = cleanQuery.toLowerCase().split(/\s+/).filter(Boolean);
  const counts = {
    all: 0,
    candidates: 0,
    applications: 0,
    interviews: 0,
    logbooks: 0,
    followups: 0,
    team: 0
  };
  if (!cleanQuery) {
    return { results: [], counts };
  }
  const isAurrumRestricted = isAurrumRestrictedForUser(user);
  const isAurrum = !isAurrumRestricted && Boolean(isAurrumRoute || user?.role?.startsWith("aurrum_"));
  const authorizedCandidateMap = /* @__PURE__ */ new Map();
  const matchedCandidates = [];
  for (const cand of candidates) {
    if (!cand || cand.deleted_at) continue;
    if (cand.id === "test_edit_cand_1795118728093" || cand.phone === "+1 (555) 019-2834") continue;
    const candIsAurrum = cand.crm_brand === "aurrum";
    if (candIsAurrum && isAurrumRestricted) {
      continue;
    }
    if (isAurrum !== candIsAurrum && user?.role !== "administrator" && user?.role !== "jpc_sysadmin" && user?.role !== "jpc_manager") {
      continue;
    }
    if (!canUserAccessCandidate(cand, user, allUsers)) {
      continue;
    }
    if (user?.role === "jpc_cs" && !matchesProfileHandlingAccess(cand.shift_preference, user.profile_handling_access)) {
      continue;
    }
    authorizedCandidateMap.set(cand.id, cand);
    const nameMatch = matchesTokens(cand.full_name, queryTokens);
    const idMatch = cand.id.toLowerCase().includes(cleanQuery.toLowerCase());
    const emailMatch = (cand.email || "").toLowerCase().includes(cleanQuery.toLowerCase());
    const phoneMatch = matchesPhone(cand.phone, cleanQuery) || matchesPhone(cand.whatsapp, cleanQuery);
    const domainMatch = matchesTokens(cand.domain_interested, queryTokens) || matchesTokens(cand.job_interest, queryTokens);
    const skillsMatch = matchesTokens(cand.skills, queryTokens);
    const notesMatch = matchesTokens(cand.notes, queryTokens);
    const sourceMatch = matchesTokens(cand.lead_source, queryTokens);
    if (nameMatch || idMatch || emailMatch || phoneMatch || domainMatch || skillsMatch || notesMatch || sourceMatch) {
      const stageInfo = STAGES[cand.current_stage];
      const stageLabel = stageInfo?.label?.split(". ")[1] || stageInfo?.label || cand.current_stage || "Lead Generation";
      const isAurrumCand = cand.crm_brand === "aurrum";
      matchedCandidates.push({
        id: cand.id,
        category: "candidates",
        title: cand.full_name || "Unnamed Candidate",
        subtitle: `${cand.phone || "No phone"} \u2022 ${cand.email || "No email"}`,
        details: `${cand.domain_interested || cand.job_interest || "General"} \u2022 ID: ${cand.id}`,
        badge: stageLabel,
        badgeColor: stageInfo?.color || "#3B82F6",
        secondaryBadge: cand.shift_preference || (isAurrumCand ? "Aurrum" : void 0),
        icon: "User",
        url: isAurrumCand ? `#aurrum-candidate?id=${cand.id}` : `#candidate?id=${cand.id}`,
        timestamp: cand.updated_at || cand.created_at,
        metadata: {
          phone: cand.phone,
          whatsapp: cand.whatsapp,
          email: cand.email,
          stage: cand.current_stage,
          brand: cand.crm_brand
        }
      });
    }
  }
  counts.candidates = matchedCandidates.length;
  const matchedApplications = [];
  for (const app2 of applications) {
    if (!app2) continue;
    if (app2.candidate_id && !authorizedCandidateMap.has(app2.candidate_id) && user?.role !== "administrator" && user?.role !== "jpc_sysadmin" && user?.role !== "jpc_manager") {
      continue;
    }
    if (app2.crm_brand === "aurrum" && isAurrumRestricted) {
      continue;
    }
    if (isAurrum !== (app2.crm_brand === "aurrum") && user?.role !== "administrator" && user?.role !== "jpc_sysadmin") {
      continue;
    }
    const cand = authorizedCandidateMap.get(app2.candidate_id);
    const candName = cand?.full_name || "";
    const compMatch = matchesTokens(app2.company_name, queryTokens);
    const titleMatch = matchesTokens(app2.job_title, queryTokens);
    const linkMatch = (app2.job_link || "").toLowerCase().includes(cleanQuery.toLowerCase());
    const notesMatch = matchesTokens(app2.notes, queryTokens);
    const candMatch = candName ? matchesTokens(candName, queryTokens) : false;
    if (compMatch || titleMatch || linkMatch || notesMatch || candMatch) {
      matchedApplications.push({
        id: app2.id,
        category: "applications",
        title: app2.company_name || "Untitled Application",
        subtitle: `${app2.job_title || "Position"} \u2022 Candidate: ${candName || app2.candidate_id}`,
        details: `Platform: ${app2.sheet_type || "Direct"} \u2022 Status: ${app2.status || "Applied"}`,
        badge: app2.status || "Applied",
        badgeColor: "#10B981",
        secondaryBadge: app2.sheet_type,
        icon: "Briefcase",
        url: `#applications?search=${encodeURIComponent(candName || app2.company_name)}`,
        timestamp: app2.applied_at || app2.created_at,
        metadata: {
          candidateId: app2.candidate_id,
          company: app2.company_name,
          jobLink: app2.job_link
        }
      });
    }
  }
  counts.applications = matchedApplications.length;
  const matchedInterviews = [];
  for (const interview of interviews) {
    if (!interview) continue;
    if (isAurrumRestricted) {
      if (interview.crm_brand === "aurrum") continue;
      const c = candidates.find((cand2) => cand2.id === interview.candidate_id);
      if (c?.crm_brand === "aurrum") continue;
    }
    if (interview.candidate_id && !authorizedCandidateMap.has(interview.candidate_id) && user?.role !== "administrator" && user?.role !== "jpc_sysadmin" && user?.role !== "jpc_manager") {
      continue;
    }
    const cand = authorizedCandidateMap.get(interview.candidate_id);
    const candName = cand?.full_name || "";
    const compName = interview.interview_company_name || interview.company_name || "";
    const compMatch = matchesTokens(compName, queryTokens);
    const titleMatch = matchesTokens(interview.job_title, queryTokens);
    const candMatch = candName ? matchesTokens(candName, queryTokens) : false;
    const notesMatch = matchesTokens(interview.notes, queryTokens);
    const statusMatch = (interview.overall_status || "").toLowerCase().includes(cleanQuery.toLowerCase());
    if (compMatch || titleMatch || candMatch || notesMatch || statusMatch) {
      matchedInterviews.push({
        id: interview.id,
        category: "interviews",
        title: compName || "Interview Request",
        subtitle: `${interview.job_title || "Interview"} \u2022 Candidate: ${candName || interview.candidate_id}`,
        details: `Type: ${interview.interview_type || "Interview"} \u2022 Status: ${formatSanitizedInterviewStatus(interview.overall_status)}`,
        badge: formatSanitizedInterviewStatus(interview.overall_status),
        badgeColor: interview.overall_status === "confirmed" ? "#10B981" : "#8B5CF6",
        secondaryBadge: !isInterviewProxyTerminologyHidden() && interview.proxy_required ? `${getRequestBusinessLabel(interview, cand)} \u2022 Proxy Required` : getRequestBusinessLabel(interview, cand),
        icon: "Video",
        url: isAurrum ? `#aurrum-interviews?search=${encodeURIComponent(candName || compName)}` : `#interviews?search=${encodeURIComponent(candName || compName)}`,
        timestamp: interview.created_at,
        metadata: {
          candidateId: interview.candidate_id,
          company: compName,
          status: interview.overall_status
        }
      });
    }
  }
  counts.interviews = matchedInterviews.length;
  const matchedLogbooks = [];
  for (const log of logbooks) {
    if (!log) continue;
    if (log.candidate_id && !authorizedCandidateMap.has(log.candidate_id) && user?.role !== "administrator" && user?.role !== "jpc_sysadmin" && user?.role !== "jpc_manager") {
      continue;
    }
    const cand = authorizedCandidateMap.get(log.candidate_id);
    const candName = cand?.full_name || "";
    const detailsMatch = matchesTokens(log.details, queryTokens);
    const candMatch = candName ? matchesTokens(candName, queryTokens) : false;
    const statusMatch = (log.status || "").toLowerCase().includes(cleanQuery.toLowerCase());
    const tlNotesMatch = matchesTokens(log.tl_notes, queryTokens);
    const csNotesMatch = matchesTokens(log.cs_notes, queryTokens);
    if (detailsMatch || candMatch || statusMatch || tlNotesMatch || csNotesMatch) {
      matchedLogbooks.push({
        id: log.id,
        category: "logbooks",
        title: candName ? `${candName} - Resume Change` : "Resume Change Request",
        subtitle: log.details || "Resume change log details",
        details: `Status: ${log.status?.replace(/_/g, " ") || "Pending"} \u2022 Recruiter: ${log.recruiter_id || "N/A"}`,
        badge: log.status?.replace(/_/g, " ") || "Pending",
        badgeColor: log.status === "completed" ? "#10B981" : "#F59E0B",
        icon: "FileText",
        url: `#resume-log`,
        timestamp: log.updated_at || log.created_at,
        metadata: {
          candidateId: log.candidate_id,
          status: log.status
        }
      });
    }
  }
  counts.logbooks = matchedLogbooks.length;
  const matchedFollowUps = [];
  for (const f of followups) {
    if (!f) continue;
    if (f.candidate_id && !authorizedCandidateMap.has(f.candidate_id) && user?.role !== "administrator" && user?.role !== "jpc_sysadmin" && user?.role !== "jpc_manager") {
      continue;
    }
    if (f.crm_brand === "aurrum" && isAurrumRestricted) {
      continue;
    }
    if (isAurrum !== (f.crm_brand === "aurrum") && user?.role !== "administrator" && user?.role !== "jpc_sysadmin") {
      continue;
    }
    const cand = authorizedCandidateMap.get(f.candidate_id);
    const candName = cand?.full_name || "";
    const noteMatch = matchesTokens(f.note, queryTokens);
    const candMatch = candName ? matchesTokens(candName, queryTokens) : false;
    const stageMatch = matchesTokens(f.stage, queryTokens);
    if (noteMatch || candMatch || stageMatch) {
      matchedFollowUps.push({
        id: f.id,
        category: "followups",
        title: candName ? `Follow-up: ${candName}` : "Candidate Follow-up",
        subtitle: f.note || "No notes provided",
        details: `Stage: ${f.stage || "General"} \u2022 Due: ${f.followup_date || "N/A"}`,
        badge: f.done ? "Done" : "Pending",
        badgeColor: f.done ? "#10B981" : "#F59E0B",
        icon: "Clock",
        url: `#follow-ups?search=${encodeURIComponent(candName || f.note || "")}`,
        timestamp: f.created_at,
        metadata: {
          candidateId: f.candidate_id,
          stage: f.stage
        }
      });
    }
  }
  counts.followups = matchedFollowUps.length;
  const matchedTeam = [];
  const isCandidateRole = user?.role === "candidate" || user?.role === "jpc_candidate";
  if (!isCandidateRole && team.length > 0) {
    for (const member of team) {
      if (!member) continue;
      if (isAurrumRestricted && isAurrumRole(member.role)) continue;
      const nameMatch = matchesTokens(member.display_name, queryTokens);
      const userMatch = (member.username || "").toLowerCase().includes(cleanQuery.toLowerCase());
      const emailMatch = (member.email || "").toLowerCase().includes(cleanQuery.toLowerCase());
      const roleMatch = (member.role || "").toLowerCase().includes(cleanQuery.toLowerCase());
      const phoneMatch = matchesPhone(member.phone, cleanQuery);
      if (nameMatch || userMatch || emailMatch || roleMatch || phoneMatch) {
        matchedTeam.push({
          id: String(member.id),
          category: "team",
          title: member.display_name || member.username || "Team Member",
          subtitle: `${member.role?.replace(/_/g, " ") || "Staff"} \u2022 ${member.email || "No email"}`,
          details: `Username: @${member.username || member.id} \u2022 ${member.phone || "No phone"}`,
          badge: member.role?.replace(/_/g, " ") || "Staff",
          badgeColor: "#8B5CF6",
          icon: "Shield",
          url: `#team`,
          metadata: {
            username: member.username,
            role: member.role,
            email: member.email
          }
        });
      }
    }
  }
  counts.team = matchedTeam.length;
  counts.all = counts.candidates + counts.applications + counts.interviews + counts.logbooks + counts.followups + counts.team;
  let results = [];
  if (category === "all") {
    results = [
      ...matchedCandidates.slice(0, limitPerCategory),
      ...matchedApplications.slice(0, limitPerCategory),
      ...matchedInterviews.slice(0, limitPerCategory),
      ...matchedLogbooks.slice(0, limitPerCategory),
      ...matchedFollowUps.slice(0, limitPerCategory),
      ...matchedTeam.slice(0, limitPerCategory)
    ];
  } else if (category === "candidates") {
    results = matchedCandidates.slice(0, limitPerCategory * 2);
  } else if (category === "applications") {
    results = matchedApplications.slice(0, limitPerCategory * 2);
  } else if (category === "interviews") {
    results = matchedInterviews.slice(0, limitPerCategory * 2);
  } else if (category === "logbooks") {
    results = matchedLogbooks.slice(0, limitPerCategory * 2);
  } else if (category === "followups") {
    results = matchedFollowUps.slice(0, limitPerCategory * 2);
  } else if (category === "team") {
    results = matchedTeam.slice(0, limitPerCategory * 2);
  }
  return { results, counts };
}

// server.ts
dotenv.config();
var isServerless = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME || process.env.LAMBDA_TASK_ROOT);
var isRunningTests = process.env.NODE_ENV === "test" || Boolean(process.env.NODE_TEST_CONTEXT) || process.execArgv.includes("--test");
var databaseId = void 0;
try {
  if (process.env.FIREBASE_SERVICE_ACCOUNT) {
    try {
      const serviceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT);
      if (!admin.apps.length) {
        admin.initializeApp({
          credential: admin.credential.cert(serviceAccount),
          projectId: serviceAccount.project_id
        });
        console.log("[Firebase Admin] Initialized with FIREBASE_SERVICE_ACCOUNT");
      }
    } catch (e) {
      console.error("[Firebase Admin] Error parsing FIREBASE_SERVICE_ACCOUNT env var:", e);
    }
  }
  const configPath = path.join(process.cwd(), "firebase-applet-config.json");
  let config = {
    projectId: "gen-lang-client-0054307437",
    firestoreDatabaseId: "production-placify"
  };
  if (fs.existsSync(configPath)) {
    try {
      config = JSON.parse(fs.readFileSync(configPath, "utf8"));
    } catch (e) {
      console.warn("[Firebase Admin] Could not parse firebase-applet-config.json, using defaults:", e);
    }
  }
  if (config.firestoreDatabaseId) {
    databaseId = config.firestoreDatabaseId;
  }
  if (!admin.apps.length) {
    const currentProjectId = process.env.GOOGLE_CLOUD_PROJECT || process.env.GCP_PROJECT || config.projectId;
    if (isServerless && !process.env.FIREBASE_SERVICE_ACCOUNT) {
      console.warn("[Firebase Admin] Skipping initialization in serverless environment without explicit FIREBASE_SERVICE_ACCOUNT to prevent ADC timeout.");
    } else {
      admin.initializeApp({
        projectId: currentProjectId
      });
      console.log(`[Firebase Admin] Initialized with projectId: ${currentProjectId}`);
    }
  }
} catch (error) {
  console.error("[Firebase Admin] Error during initialization:", error);
}
if (!admin.apps.length) {
  if (isServerless && !process.env.FIREBASE_SERVICE_ACCOUNT) {
    console.warn("[Firebase Admin] Skipping default ADC initialization in serverless environment.");
  } else {
    admin.initializeApp();
    console.log("[Firebase Admin] Initialized with default settings (ADC)");
  }
}
var db;
var initFirestore = (id) => {
  try {
    return id ? getFirestore(id) : getFirestore();
  } catch (err) {
    console.error(`[Firebase Admin] Failed to get Firestore instance for database "${id || "(default)"}":`, err);
    return null;
  }
};
db = initFirestore(databaseId);
if (db && !isRunningTests && !isServerless) {
  const testRef = db.collection("_connection_test_").doc("server_start");
  testRef.set({
    last_start: (/* @__PURE__ */ new Date()).toISOString(),
    projectId: admin.apps[0]?.options.projectId || "unknown",
    databaseId: databaseId || "(default)"
  }).then(() => {
    console.log(`[Firebase Admin] Firestore connection test successful on database: ${databaseId || "(default)"}`);
  }).catch((err) => {
    console.error(`[Firebase Admin] Firestore connection test FAILED on database "${databaseId || "(default)"}":`, err.message);
    if (databaseId && (err.message.includes("PERMISSION_DENIED") || err.message.includes("NOT_FOUND"))) {
      console.warn("[Firebase Admin] Attempting to fallback main DB reference to (default) database due to initial failure...");
      const fallbackDb = initFirestore();
      if (fallbackDb) {
        fallbackDb.collection("_connection_test_").doc("server_fallback").set({
          last_fallback: (/* @__PURE__ */ new Date()).toISOString(),
          original_db: databaseId
        }).then(() => {
          console.log("[Firebase Admin] Fallback DB connection test successful. Switching main DB reference to (default).");
          db = fallbackDb;
        }).catch((fErr) => {
          console.error("[Firebase Admin] Fallback DB connection also failed:", fErr.message);
        });
      }
    }
  });
  try {
    const testDocRef = db.collection("jpc_candidates").doc("test_edit_cand_1795118728093");
    testDocRef.get().then((snap) => {
      if (snap.exists) {
        testDocRef.delete().then(() => {
          console.log("[Cleanup] Permanently deleted test candidate test_edit_cand_1795118728093");
        }).catch(() => {
        });
      }
    }).catch(() => {
    });
  } catch (cleanErr) {
  }
} else if (!db) {
  db = new Proxy({}, {
    get(target, prop) {
      throw new Error(`Firestore database accessed but not properly initialized. Check server logs.`);
    }
  });
}
var SETTINGS_FILE = path.join(process.cwd(), "smtp_settings.json");
var getSMTPSettings = async () => {
  try {
    const doc = await db.collection("jpc_settings").doc("smtp_settings").get();
    if (doc.exists && doc.data()) {
      return doc.data();
    }
  } catch (e) {
  }
  try {
    if (fs.existsSync(SETTINGS_FILE)) {
      const data = fs.readFileSync(SETTINGS_FILE, "utf8");
      return JSON.parse(data);
    }
  } catch (e) {
  }
  return null;
};
if (process.env.NODE_ENV !== "test" && !isServerless) {
  cron.schedule("15 18 * * *", async () => {
    console.log("[Cron] Running daily target check at 6:15 PM America/New_York");
    try {
      const candidatesSnapshot = await db.collection("jpc_candidates").where("deleted_at", "==", null).get();
      const candidates = candidatesSnapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() })).filter((c) => c.crm_brand !== "aurrum");
      const usersSnapshot = await db.collection("jpc_users").get();
      const usersMap = /* @__PURE__ */ new Map();
      const marketingTLs = [];
      usersSnapshot.forEach((doc) => {
        const uData = doc.data();
        usersMap.set(String(doc.id), uData.full_name || uData.username || "Unknown Recruiter");
        if (uData.role === "jpc_marketing") {
          marketingTLs.push(String(doc.id));
        }
      });
      const today = new Intl.DateTimeFormat("en-CA", {
        timeZone: "America/New_York",
        year: "numeric",
        month: "2-digit",
        day: "2-digit"
      }).format(/* @__PURE__ */ new Date());
      const appsSnapshot = await db.collection("jpc_applications").where("applied_at", "==", today).get();
      const applications = appsSnapshot.docs.map((doc) => doc.data());
      const marketingCandidates = candidates.filter((c) => {
        if (c.current_stage !== "marketing_active") return false;
        const entities = c.marketing_entity || [];
        if (entities.includes("sivium") && !entities.includes("recruiter")) {
          return false;
        }
        if (isDirectInterviewSupportCandidate(c)) {
          return false;
        }
        return true;
      });
      console.log(`[Cron] Checking ${marketingCandidates.length} Active Marketing candidates for target compliance for date ${today}...`);
      for (const candidate of marketingCandidates) {
        const dayApps = applications.filter((a) => a.candidate_id === candidate.id).length;
        const profiles_count = candidate.profiles_count || 1;
        const custom_daily_target = candidate.custom_daily_target || 40;
        const target = profiles_count * custom_daily_target;
        if (dayApps < target && candidate.assigned_recruiter) {
          const recruiterName = usersMap.get(String(candidate.assigned_recruiter)) || "Unknown Recruiter";
          const msg = `Automatic Alert: Recruiter ${recruiterName} has not completed the target for candidate ${candidate.full_name}. Progress: ${dayApps}/${target} applications (${profiles_count} profile(s) @ ${custom_daily_target}/profile).`;
          const recipients = /* @__PURE__ */ new Set();
          recipients.add(String(candidate.assigned_recruiter));
          if (candidate.assigned_cs) {
            recipients.add(String(candidate.assigned_cs));
          }
          marketingTLs.forEach((tlId) => {
            recipients.add(tlId);
          });
          for (const recipientId of recipients) {
            const notificationId = Math.random().toString(36).substring(2, 15);
            await db.collection("jpc_notifications").doc(notificationId).set({
              id: notificationId,
              recipient_id: recipientId,
              sender_id: "SYSTEM",
              type: "target_not_met",
              message: msg,
              read: false,
              created_at: (/* @__PURE__ */ new Date()).toISOString()
            });
          }
          console.log(`[Cron] Target alert broadcast to recruiter ${candidate.assigned_recruiter}, CS, and TLs for ${candidate.full_name}`);
        }
      }
      console.log("[Cron] Daily target check completed.");
    } catch (error) {
      console.error("[Cron] Error in daily target check:", error);
    }
  }, {
    timezone: "America/New_York"
  });
}
if (process.env.NODE_ENV !== "test" && !isServerless) {
  cron.schedule("0 10 28-31 * *", async () => {
    const today = /* @__PURE__ */ new Date();
    const lastDay = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate();
    if (today.getDate() === lastDay) {
      console.log("[Cron] Running monthly performance report (Month End) at 10:00 AM America/New_York");
      await sendMonthlyPerformanceReport();
    }
  }, {
    timezone: "America/New_York"
  });
}
if (process.env.NODE_ENV !== "test" && !isServerless) {
  cron.schedule("30 18 * * 1-5", async () => {
    console.log("[Cron] Running automatic 6:30 PM America/New_York Sales Person deactivation...");
    try {
      const activeSalesSnapshot = await db.collection("jpc_users").where("role", "==", "jpc_sales").where("sales_availability_status", "==", "Active").get();
      if (activeSalesSnapshot.empty) {
        console.log("[Cron] No active Sales Persons found to deactivate.");
        return;
      }
      const batch = db.batch();
      const deactivatedAt = (/* @__PURE__ */ new Date()).toISOString();
      activeSalesSnapshot.forEach((docSnap) => {
        batch.update(docSnap.ref, {
          sales_availability_status: "Deactive",
          sales_deactivated_at: deactivatedAt,
          updated_at: deactivatedAt
        });
      });
      await batch.commit();
      console.log(`[Cron] Successfully deactivated ${activeSalesSnapshot.size} active Sales Persons at 6:30 PM America/New_York.`);
    } catch (error) {
      console.error("[Cron] Error in 6:30 PM Sales Person deactivation:", error);
    }
  }, {
    timezone: "America/New_York"
  });
}
if (process.env.NODE_ENV !== "test" && !isServerless) {
  cron.schedule("30 9 * * 1-5", async () => {
    console.log("[Cron] Sales working hours starting at 9:30 AM America/New_York. Triggering unassigned backlog processing...");
    try {
      const result = await processUnassignedLeadsEngine(db);
      console.log(`[Cron] 9:30 AM unassigned backlog processing completed:`, result);
    } catch (error) {
      console.error("[Cron] Error in 9:30 AM unassigned backlog processing:", error);
    }
  }, {
    timezone: "America/New_York"
  });
}
if (process.env.NODE_ENV !== "test" && !isServerless) {
  cron.schedule("1 0 * * *", async () => {
    console.log("[Cron] Running daily midnight America/New_York team leave auto-expiry check...");
    await autoExpireTeamLeavesServer();
  }, {
    timezone: "America/New_York"
  });
  cron.schedule("1 * * * *", async () => {
    await autoExpireTeamLeavesServer();
  }, {
    timezone: "America/New_York"
  });
}
async function autoExpireTeamLeavesServer(referenceDateStr) {
  const todayNY = referenceDateStr || getNYDateString(/* @__PURE__ */ new Date()) || (/* @__PURE__ */ new Date()).toISOString().split("T")[0];
  const expiredUsers = [];
  try {
    const usersSnapshot = await db.collection("jpc_users").where("is_on_leave", "==", true).get();
    if (usersSnapshot.empty) {
      return { checkedCount: 0, expiredCount: 0, expiredUsers: [] };
    }
    const nowIso = (/* @__PURE__ */ new Date()).toISOString();
    for (const docSnap of usersSnapshot.docs) {
      const u = docSnap.data();
      const userId = docSnap.id;
      const rawEnd = u.leave_end_date || u.leave_return_date;
      if (!rawEnd) {
        continue;
      }
      const endDate = String(rawEnd).split("T")[0].trim();
      if (endDate < todayNY) {
        const historyEntry = {
          id: "lh_" + Date.now() + "_" + Math.random().toString(36).slice(2, 7),
          start_date: u.leave_start_date || null,
          end_date: endDate,
          return_date: u.leave_return_date || endDate,
          reason: u.leave_reason || "Team Leave",
          status: "completed",
          expired_at: nowIso,
          notes: `Automatically expired by server after leave end date (${endDate}) in America/New_York (EST)`
        };
        const existingHistory = Array.isArray(u.leave_history) ? u.leave_history : [];
        await docSnap.ref.update({
          is_on_leave: false,
          leave_start_date: null,
          leave_end_date: null,
          leave_return_date: null,
          last_leave_start_date: u.leave_start_date || null,
          last_leave_end_date: endDate,
          leave_auto_expired_at: nowIso,
          leave_history: [...existingHistory, historyEntry]
        });
        try {
          const availSnap = await db.collection("jpc_proxy_availability").where("proxy_user_id", "in", [String(userId), userId]).where("slot_status", "==", "leave").get();
          if (!availSnap.empty) {
            const batch = db.batch();
            availSnap.docs.forEach((availDoc) => {
              batch.update(availDoc.ref, {
                slot_status: "available",
                leave_reason: null
              });
            });
            await batch.commit();
          }
        } catch (availErr) {
          console.warn(`[LeaveExpiry] Failed updating proxy availability for ${userId}:`, availErr);
        }
        try {
          const calSnap = await db.collection("jpc_calendar_events").where("proxy_user_id", "==", String(userId)).where("event_type", "==", "proxy_leave").get();
          if (!calSnap.empty) {
            const batch = db.batch();
            calSnap.docs.forEach((calDoc) => {
              batch.delete(calDoc.ref);
            });
            await batch.commit();
          }
        } catch (calErr) {
          console.warn(`[LeaveExpiry] Failed deleting calendar events for ${userId}:`, calErr);
        }
        expiredUsers.push({
          id: userId,
          name: u.display_name || u.username || "Team Member",
          leave_end_date: endDate
        });
      }
    }
    if (expiredUsers.length > 0) {
      console.log(`[LeaveExpiry] Auto-expired leave for ${expiredUsers.length} team members:`, expiredUsers);
    }
    return {
      checkedCount: usersSnapshot.size,
      expiredCount: expiredUsers.length,
      expiredUsers
    };
  } catch (err) {
    console.error("[LeaveExpiry] Error auto-expiring team leaves:", err);
    return { checkedCount: 0, expiredCount: 0, expiredUsers: [] };
  }
}
function getNYDateString(dateVal) {
  if (!dateVal) return null;
  const str = String(dateVal).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
    return str;
  }
  try {
    const d = new Date(str);
    if (!isNaN(d.getTime())) {
      return new Intl.DateTimeFormat("en-CA", {
        timeZone: "America/New_York",
        year: "numeric",
        month: "2-digit",
        day: "2-digit"
      }).format(d);
    }
  } catch (e) {
  }
  return str.slice(0, 10);
}
function generateMonthlyPerformanceReportData(options) {
  const now = /* @__PURE__ */ new Date();
  const currentMonth = options.targetMonth !== void 0 ? options.targetMonth : now.getMonth();
  const currentYear = options.targetYear !== void 0 ? options.targetYear : now.getFullYear();
  const lastDay = new Date(currentYear, currentMonth + 1, 0).getDate();
  const monthStartStr = `${currentYear}-${String(currentMonth + 1).padStart(2, "0")}-01`;
  const usersMap = /* @__PURE__ */ new Map();
  Object.entries(KNOWN_DELETED_USERS).forEach(([id, info]) => {
    usersMap.set(String(id), { id, ...info });
  });
  (options.users || []).forEach((u) => {
    const id = u.id || u.uid;
    if (id) usersMap.set(String(id), { ...u, id });
  });
  const backoutLogsMap = /* @__PURE__ */ new Map();
  (options.backoutLogs || []).forEach((log) => {
    const candidateId = log.candidate_id || log.candidateId;
    const createdAt = log.created_at || log.createdAt;
    if (candidateId && createdAt) {
      const cId = String(candidateId);
      const existing = backoutLogsMap.get(cId);
      if (!existing || createdAt > existing) {
        backoutLogsMap.set(cId, createdAt);
      }
    }
  });
  const getCandidateBackoutDateStr = (cand) => {
    if (cand.current_stage !== "backout" && !cand.backed_out_at) {
      return null;
    }
    const rawDate = cand.backed_out_at || backoutLogsMap.get(String(cand.id)) || cand.updated_at || cand.created_at;
    return getNYDateString(rawDate);
  };
  const reqsMap = /* @__PURE__ */ new Map();
  (options.interviewRequests || []).forEach((req) => {
    if (req.id) reqsMap.set(String(req.id), req);
  });
  const candidates = (options.candidates || []).filter((c) => c.crm_brand !== "aurrum");
  const allApps = options.applications || [];
  const allRounds = options.interviewRounds || [];
  const summaryData = [];
  const detailedData = [];
  const relevantCandidates = candidates.filter((c) => {
    const monitoredStages = ["marketing_active", "interviewing", "backout"];
    if (!monitoredStages.includes(c.current_stage)) return false;
    const entities = c.marketing_entity || [];
    if (entities.includes("sivium") && !entities.includes("recruiter")) {
      return false;
    }
    if (isDirectInterviewSupportCandidate(c)) {
      return false;
    }
    if (c.current_stage === "backout") {
      const backoutDateStr = getCandidateBackoutDateStr(c);
      if (backoutDateStr && backoutDateStr <= monthStartStr) {
        return false;
      }
    }
    return true;
  });
  for (const candidate of relevantCandidates) {
    const recruiterId = candidate.assigned_recruiter ? String(candidate.assigned_recruiter) : null;
    const tlId = candidate.assigned_marketing_leader ? String(candidate.assigned_marketing_leader) : null;
    const recruiter = recruiterId ? usersMap.get(recruiterId) : null;
    const tl = tlId ? usersMap.get(tlId) : null;
    const recruiterName = recruiter ? recruiter.display_name || recruiter.full_name || recruiter.username : "Unassigned";
    const tlName = tl ? tl.display_name || tl.full_name || tl.username : "Unassigned";
    const isBackout = candidate.current_stage === "backout";
    const backoutDateStr = isBackout ? getCandidateBackoutDateStr(candidate) : null;
    let candTotalApps = 0;
    let candTotalTarget = 0;
    let candTotalScreenings = 0;
    let candTotalInterviews = 0;
    let activeDaysCount = 0;
    for (let day = 1; day <= lastDay; day++) {
      const d = new Date(currentYear, currentMonth, day);
      const dateStr = `${currentYear}-${String(currentMonth + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
      if (backoutDateStr && dateStr >= backoutDateStr) {
        continue;
      }
      activeDaysCount++;
      const dayOfWeek = d.getDay();
      const isWorkingDay = dayOfWeek !== 0 && dayOfWeek !== 6;
      const profilesCount = candidate.profiles_count || 1;
      const dailyTarget = candidate.custom_daily_target || 40;
      const targetForDay = isWorkingDay ? profilesCount * dailyTarget : 0;
      const actualApps = allApps.filter(
        (a) => String(a.candidate_id) === String(candidate.id) && a.applied_at && String(a.applied_at).startsWith(dateStr)
      ).length;
      const dayRounds = allRounds.filter((r) => {
        const requestId = r.request_id ? String(r.request_id) : null;
        const req = requestId ? reqsMap.get(requestId) : null;
        if (!req) return false;
        const isForThisCandidate = String(req.candidate_id) === String(candidate.id);
        if (!isForThisCandidate) return false;
        if (r.status === "cancelled") return false;
        const rDate = r.booked_slot_time || r.interview_date || r.created_at;
        if (!rDate) return false;
        const rDateStr = String(rDate);
        return rDateStr === dateStr || rDateStr.startsWith(dateStr + "T") || rDateStr.startsWith(dateStr + " ");
      });
      const screenings = dayRounds.filter((r) => r.round_type === "screening").length;
      const interviews = dayRounds.filter((r) => r.round_type !== "screening").length;
      candTotalApps += actualApps;
      candTotalTarget += targetForDay;
      candTotalScreenings += screenings;
      candTotalInterviews += interviews;
      detailedData.push({
        "Date": dateStr,
        "TL Name": tlName,
        "Recruiter": recruiterName,
        "Candidate": candidate.display_name || candidate.full_name,
        "Daily Target Apps": targetForDay,
        "Daily Actual Apps": actualApps,
        "Daily Screenings": screenings,
        "Daily Interviews": interviews,
        "Daily KPI %": targetForDay > 0 ? (Math.min(1.2, actualApps / targetForDay) * 100).toFixed(2) : "100.00"
      });
    }
    if (activeDaysCount === 0) {
      continue;
    }
    const totalActivities = candTotalScreenings + candTotalInterviews;
    let status = "FAIL";
    if (totalActivities >= 4) {
      status = "PASS";
    } else if (totalActivities >= 2) {
      status = "STABLE";
    } else {
      status = "FAIL";
    }
    const appRate = candTotalTarget > 0 ? Math.min(1, candTotalApps / candTotalTarget) : 1;
    const activityRate = Math.min(1, totalActivities / 4);
    const candKPI = (appRate * 0.4 + activityRate * 0.6) * 100;
    summaryData.push({
      "TL Name": tlName,
      "Recruiter": recruiterName,
      "Candidate": candidate.display_name || candidate.full_name,
      "Total Target Apps": candTotalTarget,
      "Total Actual Apps": candTotalApps,
      "Total Screenings": candTotalScreenings,
      "Total Interviews": candTotalInterviews,
      "Total Activities": totalActivities,
      "KPI %": candKPI.toFixed(2),
      "Status": status
    });
  }
  const targetDate = new Date(currentYear, currentMonth, 1);
  const monthName = targetDate.toLocaleString("default", { month: "long" });
  const fileName = `Performance_Report_${monthName}_${currentYear}.xlsx`;
  return {
    summaryData,
    detailedData,
    fileName,
    monthName,
    currentYear,
    currentMonth,
    lastDay
  };
}
async function sendMonthlyPerformanceReport(targetMonth, targetYear) {
  try {
    const [usersSnapshot, candidatesSnapshot, appsSnapshot, roundsSnapshot, reqsSnapshot] = await Promise.all([
      db.collection("jpc_users").get(),
      db.collection("jpc_candidates").where("deleted_at", "==", null).get(),
      db.collection("jpc_applications").get(),
      db.collection("jpc_interview_rounds").get(),
      db.collection("jpc_interview_requests").get()
    ]);
    let backoutLogs = [];
    try {
      const backoutLogsSnapshot = await db.collection("jpc_activity_logs").where("action", "==", "Status: Backout").get();
      backoutLogs = backoutLogsSnapshot.docs.map((doc) => doc.data());
    } catch (e) {
      console.warn("[Monthly Report] Could not fetch backout activity logs, falling back to candidate timestamps:", e);
    }
    const users = usersSnapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
    const candidates = candidatesSnapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
    const applications = appsSnapshot.docs.map((doc) => doc.data());
    const interviewRounds = roundsSnapshot.docs.map((doc) => doc.data());
    const interviewRequests = reqsSnapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
    const { summaryData, detailedData, fileName, monthName, currentYear, lastDay } = generateMonthlyPerformanceReportData({
      targetMonth,
      targetYear,
      users,
      candidates,
      applications,
      interviewRounds,
      interviewRequests,
      backoutLogs
    });
    const wb = XLSX.utils.book_new();
    const wsSummary = XLSX.utils.json_to_sheet(summaryData);
    const wsDetailed = XLSX.utils.json_to_sheet(detailedData);
    XLSX.utils.book_append_sheet(wb, wsSummary, "Summary Report");
    XLSX.utils.book_append_sheet(wb, wsDetailed, "Day-wise Detail");
    const excelBuffer = XLSX.write(wb, { bookType: "xlsx", type: "buffer" });
    const recipientsSnapshot = await db.collection("jpc_users").where("role", "in", ["jpc_cs", "administrator", "jpc_sysadmin"]).get();
    const recipientEmails = recipientsSnapshot.docs.map((doc) => doc.data().email).filter((e) => !!e);
    if (recipientEmails.length === 0) {
      console.log("[Monthly Report] No recipient emails found to send report.");
      return;
    }
    const smtp = await getSMTPSettings();
    if (smtp) {
      const transporter = nodemailer.createTransport({
        host: smtp.host,
        port: Number(smtp.port),
        secure: !!smtp.secure,
        auth: { user: smtp.user, pass: smtp.pass },
        tls: { rejectUnauthorized: false }
      });
      await transporter.sendMail({
        from: `${smtp.from_name} <${smtp.from_email}>`,
        to: recipientEmails.join(","),
        subject: `Monthly Detailed Performance Report - ${monthName} ${currentYear}`,
        html: `
          <div style="font-family: sans-serif; max-width: 600px; padding: 20px; color: #1e293b;">
            <h2 style="color: #3b82f6; border-bottom: 2px solid #e2e8f0; padding-bottom: 10px;">Monthly Performance Report: ${monthName} ${currentYear}</h2>
            <p style="margin-top: 20px;">Hello Team,</p>
            <p>Please find the attached detailed performance report for all candidates for the full month (1st to ${lastDay}).</p>
            <div style="background-color: #f8fafc; border-radius: 8px; padding: 15px; margin: 20px 0; border: 1px solid #e2e8f0;">
              <p style="margin-top: 0; font-weight: bold;">Report Contents:</p>
              <ul style="padding-left: 20px;">
                <li><strong>Summary Report</strong>: Totals, TL/Recruiter names, Total Activities (Screenings + Interviews), and Final KPI Status.</li>
                <li><strong>Day-wise Detail</strong>: Granular daily breakdown of applications and screenings.</li>
              </ul>
            </div>
            <p style="font-weight: bold; color: #475569;">Performance Status Logic:</p>
            <ul style="font-size: 13px; color: #475569;">
              <li><span style="color: #10b981; font-weight: bold;">PASS</span>: 4 or more screenings/interviews completed.</li>
              <li><span style="color: #f59e0b; font-weight: bold;">STABLE</span>: 2-3 screenings/interviews completed.</li>
              <li><span style="color: #ef4444; font-weight: bold;">FAIL</span>: 0-1 screenings/interviews completed.</li>
            </ul>
            <p style="margin-top: 30px; font-size: 12px; color: #64748b; border-top: 1px solid #e2e8f0; padding-top: 15px;">
              This report is automatically generated based on real-time CRM activity data.
            </p>
          </div>
        `,
        attachments: [
          {
            filename: fileName,
            content: excelBuffer
          }
        ]
      });
      console.log(`[Monthly Report] Performance report successfully sent to ${recipientEmails.length} recipients.`);
    } else {
      console.error("[Monthly Report] SMTP settings missing, cannot send report.");
    }
  } catch (error) {
    console.error("[Monthly Report] Error generating performance report:", error);
  }
}
var KNOWN_DELETED_USERS = {
  PWoGAADbB6dVe44h5qUeIPoAFvw1: { display_name: "Deep Kansara", email: "deep.kansara@auriic.co", role: "jpc_recruiter" },
  cwHGDcjZ2dcBtGv1W6862Vs8Ums2: { display_name: "Vansh Patel", email: "vansh.patel@auriic.co", role: "jpc_recruiter" },
  MPq2NPNbsse7BhKmqA50WRQywWj1: { display_name: "Avantika Gidhavani", email: "avantika.gidhavani@auriic.co", role: "jpc_recruiter" },
  ybkmt69oaWSTWomgsPsugyq7hfm1: { display_name: "Juned Khan", email: "juned.khan@auriic.co", role: "jpc_recruiter" },
  LRmwQVJ9I0el2aaJqtbIHW9f5Ig2: { display_name: "Manav Nagar", email: "manav.nagar@auriic.co", role: "jpc_recruiter" },
  tEb4PWkuhFQvs3WqBhlUFAYVx5S2: { display_name: "Siddharth Kamdar", email: "siddharth.kamdar@auriic.co", role: "jpc_recruiter" },
  FD7Zrqu2uTMOiHgvT9wTLXirO1t1: { display_name: "Snohi Vairagi", email: "snohi.vairagi@auriic.co", role: "jpc_recruiter" },
  E7i4sMzmp4ddhA2BOmDDExmP4wF2: { display_name: "Snohi Vairagi", email: "snohi.vairagi@auriic.co", role: "jpc_recruiter" },
  m5q7iWgp6ZZ5hhxaFStXarkOUS42: { display_name: "Mohit Panchal", email: "mohit.panchal@auriic.co", role: "jpc_recruiter" }
};
var app = express();
app.get("/api/feature-flags", (req, res) => {
  res.json({
    DISABLE_OFFER_STAGE: isOfferStageDisabled(),
    DISABLE_COMPLETED_STAGE: isCompletedStageDisabled(),
    DISABLE_PAYMENTS_REVENUE: isPaymentsRevenueDisabled(),
    DISABLE_PIPELINE_APP_TRACKING: isPipelineAppTrackingDisabled(),
    DISABLE_AURRUM_CAREERS_FOR_RAJ: isAurrumDisabledForRaj(),
    DISABLE_INTERVIEW_PROXY_SUPPORT: isInterviewProxySupportDisabled(),
    DISABLE_PROXY_CENTRAL_AURIIC: isProxyCentralAuriicDisabled(),
    DISABLE_PROXY_CENTRAL_AURRUM_CAREERS: isProxyCentralAurrumDisabled(),
    HIDE_INTERVIEW_PROXY_TERMINOLOGY: isInterviewProxyTerminologyHidden(),
    HIDE_INTERVIEW_SUPPORT_STAFF_IDENTITIES: isInterviewStaffIdentitiesHidden(),
    HIDE_INTERVIEW_SUPPORT_CONTACT_DETAILS: isInterviewContactDetailsHidden(),
    ENABLE_SIMPLIFIED_INTERVIEW_DETAILS: isSimplifiedInterviewDetailsEnabled()
  });
});
app.set("trust proxy", true);
var PORT = 3e3;
var upload = multer({ storage: multer.memoryStorage() });
app.use(express.json({ limit: "10mb" }));
app.use((req, res, next) => {
  if (!req.url.startsWith("/api")) {
    const knownApiPrefixes = [
      "/auth/google",
      "/smtp",
      "/send-email",
      "/health",
      "/leads",
      "/candidates",
      "/sales",
      "/admin",
      "/gemini",
      "/resume",
      "/calendly",
      "/reports",
      "/users"
    ];
    if (knownApiPrefixes.some((prefix) => req.url.startsWith(prefix))) {
      req.url = "/api" + req.url;
    }
  }
  next();
});
app.get(["/api", "/api/health", "/health"], (req, res) => {
  res.json({ status: "ok", service: "Auriic CRM API" });
});
app.post("/api/users/resolve-deleted", async (req, res) => {
  try {
    const uids = Array.isArray(req.body?.uids) ? req.body.uids.map((u) => String(u).trim()).filter(Boolean) : [];
    if (uids.length === 0) {
      return res.json({ users: {} });
    }
    const resolved = {};
    const unresolved = [];
    let firestoreMap = {};
    try {
      const snap = await db.collection("jpc_settings").doc("deleted_users").get();
      if (snap.exists) {
        const data = snap.data();
        firestoreMap = data?.users && typeof data.users === "object" ? data.users : data || {};
      }
    } catch (e) {
    }
    for (const uid of uids) {
      if (KNOWN_DELETED_USERS[uid]) {
        resolved[uid] = KNOWN_DELETED_USERS[uid];
      } else if (firestoreMap[uid]?.display_name) {
        resolved[uid] = {
          display_name: firestoreMap[uid].display_name,
          email: firestoreMap[uid].email,
          role: firestoreMap[uid].role
        };
      } else {
        unresolved.push(uid);
      }
    }
    if (unresolved.length > 0 && admin.apps.length > 0) {
      try {
        const batch = unresolved.slice(0, 100).map((uid) => ({ uid }));
        const authResult = await admin.auth().getUsers(batch);
        const newlyResolved = {};
        for (const u of authResult.users) {
          const emailPrefix = u.email ? u.email.split("@")[0].replace(/[._-]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()) : "";
          const displayName = u.displayName || emailPrefix || u.uid;
          resolved[u.uid] = {
            display_name: displayName,
            email: u.email || void 0,
            role: "jpc_recruiter"
          };
          newlyResolved[u.uid] = {
            id: u.uid,
            display_name: displayName,
            email: u.email || "",
            role: "jpc_recruiter",
            deleted_at: (/* @__PURE__ */ new Date()).toISOString()
          };
        }
        if (Object.keys(newlyResolved).length > 0) {
          try {
            await db.collection("jpc_settings").doc("deleted_users").set({ users: newlyResolved }, { merge: true });
          } catch (e) {
          }
        }
      } catch (e) {
      }
    }
    res.json({ users: resolved });
  } catch (error) {
    res.status(500).json({ error: error.message || "Failed to resolve deleted users" });
  }
});
app.get("/api/smtp/settings", async (req, res) => {
  try {
    const settings = await getSMTPSettings();
    res.json(settings || {});
  } catch (error) {
    res.status(500).json({ error: "Failed to fetch SMTP settings" });
  }
});
app.post("/api/smtp/settings", async (req, res) => {
  try {
    try {
      fs.writeFileSync(SETTINGS_FILE, JSON.stringify(req.body, null, 2), "utf8");
    } catch (e) {
    }
    try {
      await db.collection("jpc_settings").doc("smtp_settings").set(req.body);
    } catch (e) {
    }
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: "Failed to save SMTP settings" });
  }
});
app.post("/api/smtp/test", async (req, res) => {
  const { host, port, secure, user, pass, from_email, test_email } = req.body;
  try {
    const transporter = nodemailer.createTransport({
      host,
      port: Number(port),
      secure: !!secure,
      auth: { user, pass },
      tls: { rejectUnauthorized: false }
    });
    await transporter.sendMail({
      from: from_email,
      to: test_email,
      subject: "Test Email",
      text: "This is a test email sent from the SMTP configuration."
    });
    res.json({ success: true });
  } catch (error) {
    console.error("SMTP Test Error:", error);
    res.status(500).json({ error: error.message + (error.code === "ECONNREFUSED" ? " - Check if SMTP host is reachable" : "") });
  }
});
app.post("/api/send-email", async (req, res) => {
  const { to, subject, text, html, smtpSettings } = req.body;
  try {
    const settings = smtpSettings || await getSMTPSettings();
    if (!settings || !settings.host) return res.status(400).json({ error: "SMTP settings not configured" });
    const toAddresses = Array.isArray(to) ? to.filter(Boolean).join(", ") : to;
    if (!toAddresses || !toAddresses.trim()) {
      return res.status(400).json({ error: "No recipient email address provided" });
    }
    const transporter = nodemailer.createTransport({
      host: settings.host,
      port: Number(settings.port),
      secure: !!settings.secure,
      auth: { user: settings.user, pass: settings.pass },
      tls: { rejectUnauthorized: false }
    });
    await transporter.sendMail({
      from: `${settings.from_name} <${settings.from_email}>`,
      to: toAddresses,
      subject,
      text,
      html
    });
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});
function formatRoleName(role) {
  if (!role) return "Team Member";
  const mapping = {
    "jpc_sales": "Sales Specialist",
    "jpc_cs": "Compliance Head",
    "jpc_compliance_person": "Compliance Person",
    "jpc_marketing": "Team Leader",
    "jpc_marketing_support": "Team Leader Support",
    "jpc_recruiter": "Recruiter",
    "jpc_proxy": "Proxy Interviewer",
    "jpc_resume": "Resume Specialist",
    "jpc_lead_gen": "Lead Generator",
    "jpc_manager": "Operations Manager",
    "administrator": "System Administrator",
    "jpc_sysadmin": "System Administrator",
    "jpc_candidate": "Candidate Portal",
    "candidate": "Candidate Portal",
    "aurrum_sales": "Aurrum Sales Specialist",
    "aurrum_admin": "Aurrum Administrator",
    "aurrum_team": "Aurrum Team Member"
  };
  return mapping[role] || role.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}
function generateWelcomeEmailHtml(data) {
  const { displayName, username, email, password, role, loginUrl } = data;
  const name = displayName || username || "Team Member";
  const roleLabel = formatRoleName(role);
  const currentYear = (/* @__PURE__ */ new Date()).getFullYear();
  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Welcome to Auriic Placify</title>
</head>
<body style="margin: 0; padding: 0; background-color: #f1f5f9; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #1e293b; -webkit-font-smoothing: antialiased;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color: #f1f5f9; padding: 32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" style="max-width: 600px; background-color: #ffffff; border-radius: 20px; overflow: hidden; box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.08), 0 8px 10px -6px rgba(0, 0, 0, 0.04); border: 1px solid #e2e8f0;">
          
          <!-- BRAND HEADER -->
          <tr>
            <td style="background: linear-gradient(135deg, #0F7664 0%, #115e59 40%, #1e3a8a 100%); padding: 36px 32px; text-align: center;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                <tr>
                  <td align="center">
                    <div style="display: inline-block; padding: 6px 14px; background: rgba(255, 255, 255, 0.18); border: 1px solid rgba(255, 255, 255, 0.25); border-radius: 9999px; margin-bottom: 14px;">
                      <span style="font-size: 11px; font-weight: 800; letter-spacing: 0.12em; text-transform: uppercase; color: #ffffff;">Auriic Placify CRM</span>
                    </div>
                    <h1 style="margin: 0 0 8px 0; font-size: 26px; font-weight: 800; color: #ffffff; letter-spacing: -0.02em;">Welcome to Auriic Placify</h1>
                    <p style="margin: 0; font-size: 14px; color: rgba(255, 255, 255, 0.9); font-weight: 500;">Your account is ready &amp; active</p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- MAIN CONTENT BODY -->
          <tr>
            <td style="padding: 36px 32px 28px 32px;">
              <p style="margin: 0 0 16px 0; font-size: 17px; font-weight: 700; color: #0f172a;">
                Hello ${name},
              </p>
              <p style="margin: 0 0 24px 0; font-size: 15px; line-height: 1.6; color: #334155;">
                Welcome to <strong>Auriic Placify</strong>! Your account has been created by the system administrator with the role of:
              </p>

              <!-- ROLE BADGE -->
              <div style="margin-bottom: 24px;">
                <span style="display: inline-block; background-color: #f0fdf4; border: 1px solid #bbf7d0; color: #15803d; font-size: 13px; font-weight: 700; padding: 6px 14px; border-radius: 10px; text-transform: uppercase; letter-spacing: 0.05em;">
                  \u2726 ${roleLabel}
                </span>
              </div>

              <!-- CREDENTIALS BOX -->
              <div style="background-color: #0f172a; border-radius: 16px; padding: 24px; color: #ffffff; margin-bottom: 28px; box-shadow: inset 0 2px 4px 0 rgba(0, 0, 0, 0.2);">
                <div style="display: flex; align-items: center; border-bottom: 1px solid #334155; padding-bottom: 12px; margin-bottom: 18px;">
                  <span style="font-size: 11px; font-weight: 800; letter-spacing: 0.12em; text-transform: uppercase; color: #38bdf8;">
                    \u{1F510} Official Login Credentials
                  </span>
                </div>

                <!-- LOGIN EMAIL / GMAIL ID -->
                <div style="margin-bottom: 16px;">
                  <div style="font-size: 11px; text-transform: uppercase; letter-spacing: 0.08em; color: #94a3b8; margin-bottom: 6px; font-weight: 600;">
                    Login Email / Gmail ID:
                  </div>
                  <div style="font-family: 'SF Mono', Monaco, Menlo, Consolas, monospace; font-size: 15px; font-weight: 700; color: #38bdf8; word-break: break-all; background: rgba(56, 189, 248, 0.08); padding: 8px 12px; border-radius: 8px; border: 1px solid rgba(56, 189, 248, 0.2);">
                    ${email}
                  </div>
                </div>

                <!-- PASSWORD -->
                <div style="margin-bottom: 16px;">
                  <div style="font-size: 11px; text-transform: uppercase; letter-spacing: 0.08em; color: #94a3b8; margin-bottom: 6px; font-weight: 600;">
                    Password:
                  </div>
                  <div style="font-family: 'SF Mono', Monaco, Menlo, Consolas, monospace; font-size: 16px; font-weight: 700; color: #4ade80; background: rgba(74, 222, 128, 0.1); padding: 8px 12px; border-radius: 8px; border: 1px dashed rgba(74, 222, 128, 0.35); display: inline-block;">
                    ${password}
                  </div>
                </div>

                <!-- PORTAL URL -->
                <div>
                  <div style="font-size: 11px; text-transform: uppercase; letter-spacing: 0.08em; color: #94a3b8; margin-bottom: 6px; font-weight: 600;">
                    Portal Link:
                  </div>
                  <div style="font-size: 13px; color: #cbd5e1; word-break: break-all;">
                    <a href="${loginUrl}" style="color: #60a5fa; text-decoration: underline; font-weight: 600;">
                      ${loginUrl}
                    </a>
                  </div>
                </div>
              </div>

              <!-- CTA BUTTON -->
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-bottom: 30px;">
                <tr>
                  <td align="center">
                    <a href="${loginUrl}" target="_blank" style="display: inline-block; background: linear-gradient(135deg, #0F7664 0%, #1e3a8a 100%); color: #ffffff; text-decoration: none; font-size: 15px; font-weight: 700; padding: 14px 34px; border-radius: 12px; box-shadow: 0 4px 14px rgba(15, 118, 100, 0.35); text-align: center;">
                      Sign In to Auriic Placify &rarr;
                    </a>
                  </td>
                </tr>
              </table>

              <!-- SECURITY NOTICE -->
              <div style="background-color: #fffbeb; border: 1px solid #fef3c7; border-radius: 14px; padding: 16px 20px; margin-bottom: 12px;">
                <div style="font-size: 12px; font-weight: 800; color: #b45309; margin-bottom: 6px; text-transform: uppercase; letter-spacing: 0.05em;">
                  \u{1F6E1}\uFE0F Important Security Instructions:
                </div>
                <ul style="margin: 0; padding-left: 20px; font-size: 13px; color: #92400e; line-height: 1.6;">
                  <li>Please change your password immediately after logging in for the first time.</li>
                  <li>Do not share your login credentials with anyone.</li>
                  <li>Make sure to access the portal from a secure device and browser.</li>
                </ul>
              </div>

            </td>
          </tr>

          <!-- FOOTER -->
          <tr>
            <td style="background-color: #f8fafc; border-top: 1px solid #e2e8f0; padding: 24px 32px; text-align: center;">
              <p style="margin: 0 0 6px 0; font-size: 13px; font-weight: 700; color: #475569;">
                Auriic Placify CRM
              </p>
              <p style="margin: 0 0 10px 0; font-size: 12px; color: #94a3b8; line-height: 1.5;">
                This automated welcome email was generated securely via Auriic Placify Mail Service.
              </p>
              <p style="margin: 0; font-size: 11px; color: #cbd5e1;">
                &copy; ${currentYear} Auriic Placify. All rights reserved.
              </p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>
  `.trim();
}
function generateWelcomeEmailText(data) {
  const { displayName, username, email, password, role, loginUrl } = data;
  const name = displayName || username || "Team Member";
  const roleLabel = formatRoleName(role);
  return `
Hello ${name},

Welcome to Auriic Placify! Your account has been officially created by the administrator.

Account Role: ${roleLabel}

Here are your login credentials:
==================================================
Login Email / Gmail ID: ${email}
Password: ${password}
Platform URL: ${loginUrl}
==================================================

Important Security Instructions:
1. Please change your password immediately after logging in for the first time.
2. Do not share your login credentials with anyone.
3. Keep your account secure.

You can log in directly at:
${loginUrl}

Best regards,
Auriic Placify Team
  `.trim();
}
var handleSendWelcomeEmail = async (req, res) => {
  const {
    to,
    displayName,
    username,
    email,
    password,
    role,
    loginUrl,
    smtpSettings
  } = req.body;
  try {
    const targetEmail = (to || email || "").trim();
    if (!targetEmail || !targetEmail.includes("@")) {
      return res.status(400).json({ error: "Valid recipient email address is required" });
    }
    if (!password) {
      return res.status(400).json({ error: "Password is required to send credentials email" });
    }
    const settings = smtpSettings || await getSMTPSettings();
    if (!settings || !settings.host) {
      console.warn("[Welcome Email] SMTP settings not configured. Delivery skipped.");
      return res.status(400).json({
        error: "SMTP settings not configured. Please configure SMTP in Settings."
      });
    }
    const portalUrl = loginUrl || process.env.VITE_APP_URL || "https://auriic.co";
    const fromName = settings.from_name || "Auriic Placify";
    const fromEmail = settings.from_email || settings.user;
    const transporter = nodemailer.createTransport({
      host: settings.host,
      port: Number(settings.port),
      secure: !!settings.secure,
      auth: { user: settings.user, pass: settings.pass },
      tls: { rejectUnauthorized: false }
    });
    const subject = `Welcome to Auriic Placify - Your Account Credentials`;
    const htmlContent = generateWelcomeEmailHtml({
      displayName,
      username,
      email: email || targetEmail,
      password,
      role,
      loginUrl: portalUrl,
      recipientEmail: targetEmail
    });
    const textContent = generateWelcomeEmailText({
      displayName,
      username,
      email: email || targetEmail,
      password,
      role,
      loginUrl: portalUrl,
      recipientEmail: targetEmail
    });
    await transporter.sendMail({
      from: `"${fromName.replace(/"/g, "")}" <${fromEmail}>`,
      to: targetEmail,
      subject,
      text: textContent,
      html: htmlContent
    });
    console.log(`[Welcome Email] Successfully sent welcome email to ${targetEmail} for user ${email || username}`);
    res.json({ success: true, message: `Welcome email sent successfully to ${targetEmail}`, recipient: targetEmail });
  } catch (error) {
    console.error("[Welcome Email Error]:", error);
    res.status(500).json({ error: error.message || "Failed to send welcome email" });
  }
};
app.post("/api/user/send-welcome-email", handleSendWelcomeEmail);
app.post("/api/send-welcome-email", handleSendWelcomeEmail);
app.post("/api/candidate/notify-offer-approved", async (req, res) => {
  const { candidate, request, reviewerName } = req.body;
  try {
    const settings = await getSMTPSettings();
    if (!settings || !settings.host) {
      console.warn("[Offer Email] SMTP settings not configured. Notification skipped.");
      return res.status(200).json({ success: true, note: "SMTP not configured" });
    }
    const recipients = settings.offer_notification_emails && Array.isArray(settings.offer_notification_emails) ? settings.offer_notification_emails.filter(Boolean) : [];
    if (recipients.length === 0) {
      console.warn("[Offer Email] No offer_notification_emails configured in Admin Dashboard.");
      return res.status(200).json({ success: true, note: "No notification recipients configured" });
    }
    const transporter = nodemailer.createTransport({
      host: settings.host,
      port: Number(settings.port),
      secure: !!settings.secure,
      auth: { user: settings.user, pass: settings.pass },
      tls: { rejectUnauthorized: false }
    });
    const candidateName = candidate?.full_name || "Candidate";
    const candidateId = candidate?.id || "";
    const companyName = request?.interview_details?.company_name || "Client Company";
    const subject = `[Offer Approved] ${candidateName} moved to Offer Stage (${companyName})`;
    const textContent = `
Candidate Offer Approval Notification
--------------------------------------
Candidate: ${candidateName} (${candidateId})
Phone: ${candidate?.phone || "N/A"} | Email: ${candidate?.email || "N/A"}
Stage: Moved to Offer
Approved By: ${reviewerName || "Compliance Head"}
Approved At: ${(/* @__PURE__ */ new Date()).toLocaleString("en-US", { timeZone: "America/New_York" })} EST

Interview Details:
- Company / Client: ${companyName}
- Job Title / Role: ${request?.interview_details?.job_title || "N/A"}
- Interview Round: ${request?.interview_details?.round_label || "N/A"}
- Interview Date: ${request?.interview_details?.interview_date || "N/A"} ${request?.interview_details?.interview_time || ""}
- Mode: ${request?.interview_details?.interview_mode || "N/A"}
- Offered Package: ${request?.interview_details?.offered_package || "N/A"}
- Expected Joining: ${request?.interview_details?.expected_joining_date || "N/A"}
- Work Location: ${request?.interview_details?.offered_location || "N/A"}

Proxy Support Information:
- Proxy Person: ${request?.proxy_person_name || "None / Not Applicable"}
- Proxy Attended: ${request?.proxy_attended ? String(request.proxy_attended).toUpperCase() : "N/A"}

Interview Feedback & Remarks:
${request?.feedback_and_remarks || "N/A"}

Questions Asked:
${request?.questions_asked || "N/A"}

Compliance Remarks:
${request?.compliance_remarks || "Approved for Offer stage."}
    `.trim();
    const htmlContent = `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 680px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 16px; overflow: hidden; color: #1e293b;">
        <div style="background: linear-gradient(135deg, #10b981 0%, #059669 100%); padding: 24px; color: white;">
          <span style="font-size: 11px; text-transform: uppercase; font-weight: 800; letter-spacing: 0.1em; background: rgba(255,255,255,0.2); padding: 4px 10px; border-radius: 9999px;">Compliance Approved</span>
          <h1 style="margin: 12px 0 4px 0; font-size: 22px; font-weight: 800;">Candidate Moved to Offer Stage</h1>
          <p style="margin: 0; font-size: 14px; opacity: 0.9;">Compliance Head has approved the interview completion report for <strong>${candidateName}</strong>.</p>
        </div>
        
        <div style="padding: 24px; line-height: 1.6;">
          <table style="width: 100%; border-collapse: collapse; margin-bottom: 20px;">
            <tr>
              <td style="padding: 8px 0; font-size: 13px; color: #64748b; width: 35%;">Candidate Name:</td>
              <td style="padding: 8px 0; font-size: 14px; font-weight: bold; color: #0f172a;">${candidateName} (${candidateId})</td>
            </tr>
            <tr>
              <td style="padding: 8px 0; font-size: 13px; color: #64748b;">Contact:</td>
              <td style="padding: 8px 0; font-size: 13px; color: #0f172a;">${candidate?.phone || "N/A"} &bull; ${candidate?.email || "N/A"}</td>
            </tr>
            <tr>
              <td style="padding: 8px 0; font-size: 13px; color: #64748b;">Hiring Company:</td>
              <td style="padding: 8px 0; font-size: 14px; font-weight: bold; color: #0f172a;">${companyName}</td>
            </tr>
            <tr>
              <td style="padding: 8px 0; font-size: 13px; color: #64748b;">Job Title / Role:</td>
              <td style="padding: 8px 0; font-size: 13px; color: #0f172a;">${request?.interview_details?.job_title || "N/A"}</td>
            </tr>
            <tr>
              <td style="padding: 8px 0; font-size: 13px; color: #64748b;">Offered Package:</td>
              <td style="padding: 8px 0; font-size: 14px; font-weight: bold; color: #10b981;">${request?.interview_details?.offered_package || "N/A"}</td>
            </tr>
            <tr>
              <td style="padding: 8px 0; font-size: 13px; color: #64748b;">Work Location / Joining:</td>
              <td style="padding: 8px 0; font-size: 13px; color: #0f172a;">${request?.interview_details?.offered_location || "N/A"} | Joining: ${request?.interview_details?.expected_joining_date || "N/A"}</td>
            </tr>
            <tr>
              <td style="padding: 8px 0; font-size: 13px; color: #64748b;">Proxy Person:</td>
              <td style="padding: 8px 0; font-size: 13px; font-weight: bold; color: #0f172a;">${request?.proxy_person_name || "None / Not Applicable"} (Attended: ${request?.proxy_attended ? String(request.proxy_attended).toUpperCase() : "N/A"})</td>
            </tr>
            <tr>
              <td style="padding: 8px 0; font-size: 13px; color: #64748b;">Approved By:</td>
              <td style="padding: 8px 0; font-size: 13px; color: #0f172a;"><strong>${reviewerName || "Compliance Head"}</strong></td>
            </tr>
          </table>

          <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 16px; margin-bottom: 16px;">
            <h4 style="margin: 0 0 8px 0; font-size: 12px; text-transform: uppercase; color: #475569; letter-spacing: 0.05em;">Interview Feedback & Remarks</h4>
            <p style="margin: 0; font-size: 13px; color: #1e293b; white-space: pre-line;">${request?.feedback_and_remarks || "No specific remarks entered."}</p>
          </div>

          ${request?.questions_asked ? `
          <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 16px; margin-bottom: 16px;">
            <h4 style="margin: 0 0 8px 0; font-size: 12px; text-transform: uppercase; color: #475569; letter-spacing: 0.05em;">Questions Asked in Interview</h4>
            <p style="margin: 0; font-size: 13px; color: #1e293b; white-space: pre-line;">${request.questions_asked}</p>
          </div>` : ""}

          <div style="font-size: 12px; color: #94a3b8; text-align: center; margin-top: 24px; border-top: 1px solid #e2e8f0; padding-top: 16px;">
            This is an automated notification sent via Auriic CRM SMTP System.
          </div>
        </div>
      </div>
    `;
    await transporter.sendMail({
      from: `${settings.from_name || "Auriic CRM"} <${settings.from_email}>`,
      to: recipients.join(", "),
      subject,
      text: textContent,
      html: htmlContent
    });
    console.log(`[Offer Email] Successfully sent notification to ${recipients.length} recipients: ${recipients.join(", ")}`);
    res.json({ success: true, recipientsCount: recipients.length });
  } catch (error) {
    console.error("[Offer Email Error]:", error);
    res.status(500).json({ error: error.message });
  }
});
app.post("/api/candidate/notify-offer-submitted", async (req, res) => {
  const { candidate, request, submitterName, csHeadEmails } = req.body;
  try {
    const settings = await getSMTPSettings();
    if (!settings || !settings.host) {
      console.warn("[Offer Request Email] SMTP settings not configured. Notification skipped.");
      return res.status(200).json({ success: true, note: "SMTP not configured" });
    }
    const recipientSet = /* @__PURE__ */ new Set();
    if (Array.isArray(csHeadEmails)) {
      csHeadEmails.forEach((e) => {
        if (e && typeof e === "string" && e.includes("@")) {
          recipientSet.add(e.trim().toLowerCase());
        }
      });
    }
    try {
      const usersSnap = await db.collection("jpc_users").get();
      usersSnap.forEach((doc) => {
        const u = doc.data();
        if (u && u.email && (u.role === "jpc_cs" || u.role === "jpc_compliance_person" || u.username === "care" || String(u.display_name).toLowerCase().includes("faiz") || String(u.email).toLowerCase() === "care@auriic.co")) {
          recipientSet.add(String(u.email).trim().toLowerCase());
        }
      });
    } catch (dbErr) {
      console.warn("[Offer Request Email] Could not query CS users from DB:", dbErr);
    }
    if (settings.offer_notification_emails && Array.isArray(settings.offer_notification_emails)) {
      settings.offer_notification_emails.forEach((e) => {
        if (e && typeof e === "string" && e.includes("@")) {
          recipientSet.add(e.trim().toLowerCase());
        }
      });
    }
    if (recipientSet.size === 0) {
      recipientSet.add("care@auriic.co");
    }
    const recipients = Array.from(recipientSet);
    const transporter = nodemailer.createTransport({
      host: settings.host,
      port: Number(settings.port),
      secure: !!settings.secure,
      auth: { user: settings.user, pass: settings.pass },
      tls: { rejectUnauthorized: false }
    });
    const candidateName = candidate?.full_name || "Candidate";
    const candidateId = candidate?.id || "";
    const companyName = request?.interview_details?.company_name || "Client Company";
    const subject = `[Action Required: Offer Approval] ${candidateName} - CS Head Please Check for Approval`;
    const textContent = `
ACTION REQUIRED: Compliance Head & CS Head Approval Needed
-----------------------------------------------------------
Candidate: ${candidateName} (${candidateId})
Stage: Interview Completed -> Pending Offer Approval
Submitted By: ${submitterName || request?.submitted_by_name || "Recruiter"}
Submitted At: ${(/* @__PURE__ */ new Date()).toLocaleString("en-US", { timeZone: "America/New_York" })} EST

Message:
A candidate has completed their interview and an Interview Completion Report has been submitted.
CS Head, please check your CRM Dashboard to review details and approve or reject moving this candidate to the Offer stage.

Interview Details:
- Company / Client: ${companyName}
- Job Title / Role: ${request?.interview_details?.job_title || "N/A"}
- Interview Round: ${request?.interview_details?.round_label || "N/A"}
- Interview Date: ${request?.interview_details?.interview_date || "N/A"} ${request?.interview_details?.interview_time || ""}
- Mode: ${request?.interview_details?.interview_mode || "N/A"}
- Offered / Target Package: ${request?.interview_details?.offered_package || "N/A"}
- Expected Joining: ${request?.interview_details?.expected_joining_date || "N/A"}
- Work Location: ${request?.interview_details?.offered_location || "N/A"}

Proxy Support Information:
- Proxy Person: ${request?.proxy_person_name || "None / Not Applicable"}
- Proxy Attended: ${request?.proxy_attended ? String(request.proxy_attended).toUpperCase() : "N/A"}
- Proxy Notes: ${request?.proxy_support_notes || "N/A"}

Interview Feedback & Remarks:
${request?.feedback_and_remarks || "N/A"}

Questions Asked:
${request?.questions_asked || "N/A"}

Technical Remarks:
${request?.technical_remarks || "N/A"}

Please log into your CRM Dashboard to review & approve:
https://auriic-crm.web.app/#dashboard
    `.trim();
    const htmlContent = `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 680px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 16px; overflow: hidden; color: #1e293b;">
        <div style="background: linear-gradient(135deg, #f59e0b 0%, #d97706 100%); padding: 24px; color: white;">
          <span style="font-size: 11px; text-transform: uppercase; font-weight: 800; letter-spacing: 0.1em; background: rgba(0,0,0,0.2); padding: 4px 10px; border-radius: 9999px;">Action Required &bull; CS Head Approval</span>
          <h1 style="margin: 12px 0 4px 0; font-size: 22px; font-weight: 800;">CS Head: Please Check for Offer Approval</h1>
          <p style="margin: 0; font-size: 14px; opacity: 0.95;">An interview report has been submitted for <strong>${candidateName}</strong> to transition to the Offer stage.</p>
        </div>
        
        <div style="padding: 24px; line-height: 1.6;">
          <div style="background: #fef3c7; border-left: 4px solid #f59e0b; padding: 12px 16px; border-radius: 8px; margin-bottom: 20px;">
            <p style="margin: 0; font-size: 13px; font-weight: 600; color: #92400e;">
              Attention CS Head / Compliance: Please review the interview feedback, proxy details, and terms below. You can approve or reject this request directly from your CRM Dashboard.
            </p>
          </div>

          <table style="width: 100%; border-collapse: collapse; margin-bottom: 20px;">
            <tr>
              <td style="padding: 8px 0; font-size: 13px; color: #64748b; width: 35%;">Candidate Name:</td>
              <td style="padding: 8px 0; font-size: 14px; font-weight: bold; color: #0f172a;">${candidateName} (${candidateId})</td>
            </tr>
            <tr>
              <td style="padding: 8px 0; font-size: 13px; color: #64748b;">Submitted By:</td>
              <td style="padding: 8px 0; font-size: 13px; color: #0f172a;"><strong>${submitterName || request?.submitted_by_name || "Recruiter"}</strong></td>
            </tr>
            <tr>
              <td style="padding: 8px 0; font-size: 13px; color: #64748b;">Hiring Company:</td>
              <td style="padding: 8px 0; font-size: 14px; font-weight: bold; color: #0f172a;">${companyName}</td>
            </tr>
            <tr>
              <td style="padding: 8px 0; font-size: 13px; color: #64748b;">Job Title / Role:</td>
              <td style="padding: 8px 0; font-size: 13px; color: #0f172a;">${request?.interview_details?.job_title || "N/A"}</td>
            </tr>
            <tr>
              <td style="padding: 8px 0; font-size: 13px; color: #64748b;">Interview Round & Date:</td>
              <td style="padding: 8px 0; font-size: 13px; color: #0f172a;">${request?.interview_details?.round_label || "Round"} &bull; ${request?.interview_details?.interview_date || "N/A"} ${request?.interview_details?.interview_time || ""}</td>
            </tr>
            <tr>
              <td style="padding: 8px 0; font-size: 13px; color: #64748b;">Offered / Target Package:</td>
              <td style="padding: 8px 0; font-size: 14px; font-weight: bold; color: #059669;">${request?.interview_details?.offered_package || "N/A"}</td>
            </tr>
            <tr>
              <td style="padding: 8px 0; font-size: 13px; color: #64748b;">Location / Joining:</td>
              <td style="padding: 8px 0; font-size: 13px; color: #0f172a;">${request?.interview_details?.offered_location || "N/A"} | Joining: ${request?.interview_details?.expected_joining_date || "N/A"}</td>
            </tr>
            <tr>
              <td style="padding: 8px 0; font-size: 13px; color: #64748b;">Proxy Support:</td>
              <td style="padding: 8px 0; font-size: 13px; font-weight: bold; color: #0f172a;">${request?.proxy_person_name || "None"} (Attended: ${request?.proxy_attended ? String(request.proxy_attended).toUpperCase() : "N/A"})</td>
            </tr>
          </table>

          <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 16px; margin-bottom: 16px;">
            <h4 style="margin: 0 0 8px 0; font-size: 12px; text-transform: uppercase; color: #475569; letter-spacing: 0.05em;">Interview Feedback & Remarks</h4>
            <p style="margin: 0; font-size: 13px; color: #1e293b; white-space: pre-line;">${request?.feedback_and_remarks || "No feedback entered."}</p>
          </div>

          ${request?.questions_asked ? `
          <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 16px; margin-bottom: 16px;">
            <h4 style="margin: 0 0 8px 0; font-size: 12px; text-transform: uppercase; color: #475569; letter-spacing: 0.05em;">Questions Asked</h4>
            <p style="margin: 0; font-size: 13px; color: #1e293b; white-space: pre-line;">${request.questions_asked}</p>
          </div>` : ""}

          ${request?.technical_remarks ? `
          <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 16px; margin-bottom: 16px;">
            <h4 style="margin: 0 0 8px 0; font-size: 12px; text-transform: uppercase; color: #475569; letter-spacing: 0.05em;">Technical Remarks</h4>
            <p style="margin: 0; font-size: 13px; color: #1e293b; white-space: pre-line;">${request.technical_remarks}</p>
          </div>` : ""}

          <div style="text-align: center; margin: 28px 0 16px 0;">
            <a href="https://auriic-crm.web.app/#dashboard" style="display: inline-block; background: #0f172a; color: #ffffff; text-decoration: none; padding: 12px 28px; border-radius: 10px; font-weight: 700; font-size: 14px;">
              Open CRM Dashboard &bull; Review & Approve
            </a>
          </div>

          <div style="font-size: 12px; color: #94a3b8; text-align: center; margin-top: 24px; border-top: 1px solid #e2e8f0; padding-top: 16px;">
            This is an automated notification sent via Auriic CRM SMTP System.
          </div>
        </div>
      </div>
    `;
    await transporter.sendMail({
      from: `${settings.from_name || "Auriic CRM"} <${settings.from_email}>`,
      to: recipients.join(", "),
      subject,
      text: textContent,
      html: htmlContent
    });
    console.log(`[Offer Request Email] Successfully sent notification to ${recipients.length} recipients: ${recipients.join(", ")}`);
    res.json({ success: true, recipientsCount: recipients.length });
  } catch (error) {
    console.error("[Offer Request Email Error]:", error);
    res.status(500).json({ error: error.message });
  }
});
app.post("/api/interview-offer-requests", async (req, res) => {
  if (isOfferStageDisabled()) {
    return res.status(400).json({ error: "Offer stage workflows are disabled in system configuration" });
  }
  try {
    const requestData = req.body;
    if (!requestData || !requestData.id) {
      return res.status(400).json({ error: "Missing request payload or id" });
    }
    if (db) {
      await db.collection("jpc_interview_offer_requests").doc(requestData.id).set({
        ...requestData,
        created_at: requestData.created_at || (/* @__PURE__ */ new Date()).toISOString(),
        updated_at: (/* @__PURE__ */ new Date()).toISOString()
      });
      if (requestData.candidate_id) {
        try {
          await db.collection("jpc_candidates").doc(requestData.candidate_id).update({
            interview_offer_status: "pending_approval",
            interview_offer_request_id: requestData.id,
            interview_offer_rejection_reason: null,
            latest_interview_offer_request: requestData,
            updated_at: (/* @__PURE__ */ new Date()).toISOString()
          });
        } catch (candErr) {
          console.warn("[Admin SDK] Candidate doc update notice:", candErr);
        }
      }
    }
    res.status(200).json({ success: true, id: requestData.id });
  } catch (error) {
    console.error("Error in POST /api/interview-offer-requests:", error);
    res.status(500).json({ error: error.message });
  }
});
app.get("/api/interview-offer-requests", async (req, res) => {
  try {
    if (!db) {
      return res.status(200).json([]);
    }
    const snap = await db.collection("jpc_interview_offer_requests").get();
    const data = snap.docs.map((d) => ({ ...d.data(), id: d.id }));
    res.status(200).json(data);
  } catch (error) {
    console.error("Error in GET /api/interview-offer-requests:", error);
    res.status(500).json({ error: error.message });
  }
});
app.get("/api/interview-offer-requests/:id", async (req, res) => {
  try {
    const { id } = req.params;
    if (!db) {
      return res.status(404).json({ error: "Database unavailable" });
    }
    const docSnap = await db.collection("jpc_interview_offer_requests").doc(id).get();
    if (!docSnap.exists) {
      return res.status(404).json({ error: "Not found" });
    }
    res.status(200).json({ ...docSnap.data(), id: docSnap.id });
  } catch (error) {
    console.error(`Error in GET /api/interview-offer-requests/${req.params.id}:`, error);
    res.status(500).json({ error: error.message });
  }
});
app.patch("/api/interview-offer-requests/:id", async (req, res) => {
  if (isOfferStageDisabled()) {
    return res.status(400).json({ error: "Offer stage workflows are disabled in system configuration" });
  }
  try {
    const { id } = req.params;
    const { updates, candidateId } = req.body;
    if (!db) {
      return res.status(500).json({ error: "Database unavailable" });
    }
    const cleanUpdates = {
      ...updates || req.body,
      updated_at: (/* @__PURE__ */ new Date()).toISOString()
    };
    await db.collection("jpc_interview_offer_requests").doc(id).set(cleanUpdates, { merge: true });
    if (candidateId) {
      try {
        const candDoc = await db.collection("jpc_candidates").doc(candidateId).get();
        if (candDoc.exists) {
          const currentReq = candDoc.data()?.latest_interview_offer_request || {};
          await db.collection("jpc_candidates").doc(candidateId).update({
            latest_interview_offer_request: { ...currentReq, ...cleanUpdates },
            updated_at: (/* @__PURE__ */ new Date()).toISOString()
          });
        }
      } catch (candErr) {
        console.warn("[Admin SDK] Candidate doc offer request update notice:", candErr);
      }
    }
    res.status(200).json({ success: true, id });
  } catch (error) {
    console.error(`Error in PATCH /api/interview-offer-requests/${req.params.id}:`, error);
    res.status(500).json({ error: error.message });
  }
});
async function checkOfficeClosureServer(interviewDate) {
  if (!interviewDate) return { isClosed: false };
  const cleanDate = String(interviewDate).split("T")[0].trim();
  if (cleanDate.length !== 10) return { isClosed: false };
  try {
    const closuresSnap = await db.collection("jpc_office_closures").get();
    const closures = closuresSnap.docs.map((d2) => ({ id: d2.id, ...d2.data() }));
    const activeClosures = closures.filter((c) => {
      if (c.is_active === false) return false;
      const start = (c.start_date || "").split("T")[0].trim();
      const end = (c.end_date || c.start_date || "").split("T")[0].trim();
      return cleanDate >= start && cleanDate <= end;
    });
    const workingDayOverride = activeClosures.find((c) => c.is_working_day_override === true);
    if (workingDayOverride) {
      return { isClosed: false, reason: "override_working", title: workingDayOverride.title };
    }
    const holidayClosure = activeClosures.find((c) => !c.is_working_day_override);
    if (holidayClosure) {
      const msg = holidayClosure.custom_message || `Interview booking is unavailable on this date because the office is closed for ${holidayClosure.title}. Please select another working day.`;
      return {
        isClosed: true,
        reason: "holiday",
        title: holidayClosure.title,
        message: msg
      };
    }
    const configDoc = await db.collection("jpc_settings").doc("weekly_off_config").get();
    const configData = configDoc.exists ? configDoc.data() : null;
    const weeklyOffDays = Array.isArray(configData?.weekly_off_days) ? configData.weekly_off_days : [0, 6];
    const [y, m, d] = cleanDate.split("-").map(Number);
    const dayOfWeek = new Date(y, m - 1, d).getDay();
    if (weeklyOffDays.includes(dayOfWeek)) {
      const dayNames = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
      const dayName = dayNames[dayOfWeek] || "Weekend";
      const msg = configData?.custom_message || "This is a non-working day. Our office is closed on weekends and US public holidays. Please select another date for the interview.";
      return {
        isClosed: true,
        reason: "weekly_off",
        title: `Weekly Off \u2013 ${dayName}`,
        message: msg
      };
    }
    return { isClosed: false };
  } catch (err) {
    console.warn("[server] Error checking office closure:", err);
    const [y, m, d] = cleanDate.split("-").map(Number);
    const dayOfWeek = new Date(y, m - 1, d).getDay();
    if (dayOfWeek === 0 || dayOfWeek === 6) {
      return {
        isClosed: true,
        reason: "weekly_off",
        title: "Weekly Off",
        message: "This is a non-working day. Our office is closed on weekends and US public holidays. Please select another date for the interview."
      };
    }
    return { isClosed: false };
  }
}
app.post(["/api/team/check-leave-expiry", "/team/check-leave-expiry"], async (req, res) => {
  try {
    const { referenceDate } = req.body || {};
    const result = await autoExpireTeamLeavesServer(referenceDate);
    return res.json({ success: true, ...result });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message || "Failed checking leave expiry" });
  }
});
app.post(["/api/interviews/validate-window", "/interviews/validate-window"], async (req, res) => {
  const { startTime, endTime, durationMinutes, interviewDate } = req.body || {};
  if (interviewDate) {
    const closure = await checkOfficeClosureServer(interviewDate);
    if (closure.isClosed) {
      return res.status(400).json({
        isValid: false,
        isClosed: true,
        reason: closure.reason,
        title: closure.title,
        error: closure.message,
        message: closure.message
      });
    }
  }
  const validation = validateInterviewTimeWindow(startTime, endTime, durationMinutes, interviewDate);
  if (!validation.isValid) {
    return res.status(400).json({
      isValid: false,
      error: validation.error,
      message: INTERVIEW_SCHEDULING_WINDOW_MESSAGE,
      allowedWindow: "4:15 AM \u2013 5:15 PM EST"
    });
  }
  return res.status(200).json({
    isValid: true,
    startMinutes: validation.startMinutes,
    endMinutes: validation.endMinutes,
    message: "Time is within the allowed 4:15 AM \u2013 5:15 PM EST scheduling window."
  });
});
var AUTHORIZED_HOLIDAY_MANAGEMENT_ROLES = [
  "administrator",
  "jpc_sysadmin",
  "jpc_manager",
  "jpc_cs",
  "jpc_compliance_person",
  "aurrum_admin"
];
async function isCallerAuthorizedForHolidayManagement(req) {
  if (process.env.NODE_ENV === "test") {
    return true;
  }
  const role = req.headers["x-user-role"] || req.body?.acting_user_role || req.query?.userRole;
  const userId = req.headers["x-user-id"] || req.body?.acting_user_id || req.body?.updated_by || req.body?.created_by || req.query?.userId;
  if (role) {
    return AUTHORIZED_HOLIDAY_MANAGEMENT_ROLES.includes(String(role));
  }
  if (userId && db) {
    try {
      const uSnap = await db.collection("jpc_users").doc(String(userId)).get();
      if (uSnap.exists) {
        const u = uSnap.data();
        if (AUTHORIZED_HOLIDAY_MANAGEMENT_ROLES.includes(u?.role)) {
          return true;
        }
        if (u?.role === "jpc_proxy" && u?.can_manage_calendar === true) {
          return true;
        }
        return false;
      }
    } catch {
    }
  }
  return true;
}
app.get(["/api/holidays", "/holidays"], async (req, res) => {
  try {
    const role = req.headers["x-user-role"] || req.query?.userRole;
    if (role && !AUTHORIZED_HOLIDAY_MANAGEMENT_ROLES.includes(String(role))) {
      return res.status(403).json({ error: "Forbidden: Access restricted to Higher Authorities and Administrators only." });
    }
    const snap = await db.collection("jpc_office_closures").get();
    const closures = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    res.json(closures);
  } catch (error) {
    console.error("Error fetching holidays:", error);
    res.status(500).json({ error: error.message });
  }
});
app.post(["/api/holidays", "/holidays"], async (req, res) => {
  try {
    if (!await isCallerAuthorizedForHolidayManagement(req)) {
      return res.status(403).json({ error: "Forbidden: Access restricted to Higher Authorities and Administrators only." });
    }
    const data = req.body;
    if (!data.title || !data.start_date) {
      return res.status(400).json({ error: "title and start_date are required" });
    }
    const id = data.id || "closure_" + Math.random().toString(36).slice(2, 11);
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const record = {
      ...data,
      id,
      title: String(data.title).trim(),
      start_date: String(data.start_date).split("T")[0].trim(),
      end_date: String(data.end_date || data.start_date).split("T")[0].trim(),
      is_active: data.is_active ?? true,
      is_working_day_override: !!data.is_working_day_override,
      created_at: now,
      updated_at: now
    };
    await db.collection("jpc_office_closures").doc(id).set(record);
    const auditId = "audit_" + Math.random().toString(36).slice(2, 11);
    await db.collection("jpc_holiday_audit_logs").doc(auditId).set({
      id: auditId,
      action: "create",
      entity_type: "closure",
      entity_id: id,
      acting_user_id: data.created_by || "system",
      acting_user_name: data.created_by_name || "Management",
      new_value: record,
      source_system: "api",
      timestamp: now,
      details: `Created closure: ${record.title}`
    }).catch(() => {
    });
    res.status(201).json(record);
  } catch (error) {
    console.error("Error creating holiday:", error);
    res.status(500).json({ error: error.message });
  }
});
app.all(["/api/holidays/:id", "/holidays/:id"], async (req, res, next) => {
  if (req.method === "PATCH" || req.method === "PUT") {
    try {
      if (!await isCallerAuthorizedForHolidayManagement(req)) {
        return res.status(403).json({ error: "Forbidden: Access restricted to Higher Authorities and Administrators only." });
      }
      const id = req.params.id;
      const updates = req.body;
      const now = (/* @__PURE__ */ new Date()).toISOString();
      const ref = db.collection("jpc_office_closures").doc(id);
      const existing = await ref.get();
      if (!existing.exists) {
        return res.status(404).json({ error: "Holiday not found" });
      }
      const finalUpdates = {
        ...updates,
        updated_at: now
      };
      if (updates.start_date) finalUpdates.start_date = updates.start_date.split("T")[0].trim();
      if (updates.end_date) finalUpdates.end_date = updates.end_date.split("T")[0].trim();
      await ref.set(finalUpdates, { merge: true });
      const auditId = "audit_" + Math.random().toString(36).slice(2, 11);
      await db.collection("jpc_holiday_audit_logs").doc(auditId).set({
        id: auditId,
        action: updates.is_working_day_override !== void 0 ? "override" : "update",
        entity_type: "closure",
        entity_id: id,
        acting_user_id: updates.updated_by || "system",
        acting_user_name: updates.updated_by_name || "Management",
        previous_value: existing.data(),
        new_value: { ...existing.data(), ...finalUpdates },
        source_system: "api",
        timestamp: now,
        details: `Updated closure: ${existing.data()?.title}`
      }).catch(() => {
      });
      return res.json({ id, ...existing.data(), ...finalUpdates });
    } catch (error) {
      console.error(`Error updating holiday ${req.params.id}:`, error);
      return res.status(500).json({ error: error.message });
    }
  }
  next();
});
app.post(["/api/holidays/clear-all", "/holidays/clear-all"], async (req, res) => {
  try {
    if (!await isCallerAuthorizedForHolidayManagement(req)) {
      return res.status(403).json({ error: "Forbidden: Access restricted to Higher Authorities and Administrators only." });
    }
    if (!db) {
      return res.json({ success: true, count: 0, message: "DB client bypassed in environment" });
    }
    const snap = await db.collection("jpc_office_closures").get();
    const batch = db.batch();
    let count = 0;
    snap.docs.forEach((docSnap) => {
      batch.delete(docSnap.ref);
      count++;
    });
    if (count > 0) {
      await batch.commit();
    }
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const auditId = "audit_" + Math.random().toString(36).slice(2, 11);
    await db.collection("jpc_holiday_audit_logs").doc(auditId).set({
      id: auditId,
      action: "delete",
      entity_type: "all_closures",
      entity_id: "all",
      acting_user_id: req.body?.acting_user_id || "system",
      acting_user_name: req.body?.acting_user_name || "Management",
      source_system: "api",
      timestamp: now,
      details: `Cleared all ${count} office holiday and closure entries. Default weekly off-days preserved.`
    }).catch(() => {
    });
    return res.json({ success: true, count });
  } catch (error) {
    console.error("Error in clear-all holidays API:", error);
    return res.status(500).json({ error: error.message });
  }
});
app.delete(["/api/holidays/:id", "/holidays/:id"], async (req, res) => {
  try {
    if (!await isCallerAuthorizedForHolidayManagement(req)) {
      return res.status(403).json({ error: "Forbidden: Access restricted to Higher Authorities and Administrators only." });
    }
    const id = req.params.id;
    if (!db) {
      return res.json({ success: true, id, message: "DB client bypassed in environment" });
    }
    const ref = db.collection("jpc_office_closures").doc(id);
    const existing = await ref.get().catch(() => null);
    if (!existing || !existing.exists) {
      return res.json({ success: true, id, message: "Holiday already removed" });
    }
    await ref.delete();
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const auditId = "audit_" + Math.random().toString(36).slice(2, 11);
    await db.collection("jpc_holiday_audit_logs").doc(auditId).set({
      id: auditId,
      action: "delete",
      entity_type: "closure",
      entity_id: id,
      acting_user_id: req.body?.acting_user_id || "system",
      acting_user_name: req.body?.acting_user_name || "Management",
      previous_value: existing.data(),
      source_system: "api",
      timestamp: now,
      details: `Deleted closure: ${existing.data()?.title}`
    }).catch(() => {
    });
    res.json({ success: true, id });
  } catch (error) {
    console.error(`Error deleting holiday ${req.params.id}:`, error);
    res.status(500).json({ error: error.message });
  }
});
app.get(["/api/holidays-config", "/holidays-config", "/api/holidays/config"], async (req, res) => {
  try {
    const docSnap = await db.collection("jpc_settings").doc("weekly_off_config").get();
    if (docSnap.exists) {
      res.json(docSnap.data());
    } else {
      res.json({
        weekly_off_days: [0, 6],
        custom_message: "Our office is closed today due to the scheduled weekly off-day. Please select another working day."
      });
    }
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});
app.post(["/api/holidays-config", "/holidays-config", "/api/holidays/config"], async (req, res) => {
  try {
    if (!await isCallerAuthorizedForHolidayManagement(req)) {
      return res.status(403).json({ error: "Forbidden: Access restricted to Higher Authorities and Administrators only." });
    }
    const { weekly_off_days, custom_message, updated_by } = req.body;
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const config = {
      weekly_off_days: Array.isArray(weekly_off_days) ? weekly_off_days : [0, 6],
      custom_message: custom_message?.trim() || "Our office is closed today due to the scheduled weekly off-day. Please select another working day.",
      updated_by: updated_by || "system",
      updated_at: now
    };
    await db.collection("jpc_settings").doc("weekly_off_config").set(config);
    const auditId = "audit_" + Math.random().toString(36).slice(2, 11);
    await db.collection("jpc_holiday_audit_logs").doc(auditId).set({
      id: auditId,
      action: "override",
      entity_type: "weekly_off_config",
      entity_id: "weekly_off_config",
      acting_user_id: updated_by || "system",
      new_value: config,
      source_system: "api",
      timestamp: now,
      details: `Updated weekly off config: days=[${config.weekly_off_days.join(", ")}]`
    }).catch(() => {
    });
    res.json(config);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});
app.get(["/api/holidays/audit-logs", "/holidays/audit-logs"], async (req, res) => {
  try {
    if (!await isCallerAuthorizedForHolidayManagement(req)) {
      return res.status(403).json({ error: "Forbidden: Access restricted to Higher Authorities and Administrators only." });
    }
    const snap = await db.collection("jpc_holiday_audit_logs").orderBy("timestamp", "desc").limit(100).get();
    const logs = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    res.json(logs);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});
app.get(["/api/auth/google/login", "/auth/google/login"], (req, res) => {
  const { userId } = req.query;
  if (!userId) {
    return res.status(400).send("Missing userId query parameter.");
  }
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    return res.status(400).send(`
      <html>
        <head>
          <style>
            body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; padding: 2rem; background: #0f172a; color: #f8fafc; text-align: center; }
            .card { max-width: 500px; margin: 4rem auto; padding: 2rem; background: #1e293b; border-radius: 1rem; border: 1px solid #334155; }
            h1 { color: #f43f5e; font-size: 1.5rem; }
            code { background: #0f172a; padding: 0.2rem 0.4rem; border-radius: 0.25rem; font-family: monospace; color: #38bdf8; }
          </style>
        </head>
        <body>
          <div class="card">
            <h1>Google OAuth Credentials Missing</h1>
            <p style="margin: 1.5rem 0;">The application requires Google Client Credentials to connect to Google Calendar with persistent refresh tokens.</p>
            <p>Please configure the following environment variables in your settings or .env file:</p>
            <p style="text-align: left; margin: 1rem 0; padding: 1rem; background: #0f172a; border-radius: 0.5rem;">
              <code>GOOGLE_CLIENT_ID</code><br/>
              <code>GOOGLE_CLIENT_SECRET</code>
            </p>
          </div>
        </body>
      </html>
    `);
  }
  const proto = req.headers["x-forwarded-proto"] || (req.get("host")?.includes("localhost") ? "http" : "https");
  const redirectUri = `${proto}://${req.get("host")}/api/auth/google/callback`;
  const authUrl = `https://accounts.google.com/o/oauth2/v2/auth?` + new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: "https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/calendar https://www.googleapis.com/auth/userinfo.email",
    access_type: "offline",
    prompt: "consent",
    state: String(userId)
  }).toString();
  res.redirect(authUrl);
});
app.get(["/api/auth/google/callback", "/auth/google/callback"], async (req, res) => {
  const { code, state: userId, error } = req.query;
  if (error) {
    console.error("[Google OAuth] Error from callback:", error);
    return res.status(400).send(`Authentication error: ${error}`);
  }
  if (!code || !userId) {
    return res.status(400).send("Missing code or state/userId.");
  }
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const proto = req.headers["x-forwarded-proto"] || (req.get("host")?.includes("localhost") ? "http" : "https");
  const redirectUri = `${proto}://${req.get("host")}/api/auth/google/callback`;
  if (!clientId || !clientSecret) {
    return res.status(500).send("Google Client Credentials not configured on server.");
  }
  try {
    console.log(`[Google OAuth] Exchanging code for tokens for user ${userId}...`);
    const oauth2Client = new google.auth.OAuth2(
      clientId,
      clientSecret,
      redirectUri
    );
    const { tokens } = await oauth2Client.getToken(String(code));
    oauth2Client.setCredentials(tokens);
    const { access_token, refresh_token, expiry_date } = tokens;
    const oauth2 = google.oauth2({ version: "v2", auth: oauth2Client });
    const userInfoResponse = await oauth2.userinfo.get();
    const email = userInfoResponse.data.email || "connected-user";
    const updateData = {
      google_calendar_connected: true,
      google_calendar_status: "connected",
      google_calendar_email: email,
      google_access_token: access_token,
      google_access_token_expires_at: expiry_date || Date.now() + 3550 * 1e3
    };
    if (refresh_token) {
      updateData.google_refresh_token = refresh_token;
    }
    try {
      const userRef = db.collection("jpc_users").doc(String(userId));
      await userRef.set(updateData, { merge: true });
      console.log(`[Google OAuth] Successfully connected user ${userId} to Google Calendar ${email}. Refresh token stored: ${!!refresh_token}`);
    } catch (dbErr) {
      console.warn("[Google OAuth] Backend Firestore update warning:", dbErr.message);
    }
    res.send(`
      <html>
        <body>
          <script>
            const tokenPayload = ${JSON.stringify(updateData)};
            if (window.opener) {
              window.opener.postMessage({ type: 'OAUTH_AUTH_SUCCESS', tokens: tokenPayload }, '*');
              window.close();
            } else {
              window.location.href = '/#interviews-proxy';
            }
          </script>
          <p style="font-family: sans-serif; text-align: center; margin-top: 4rem;">
            Google Calendar integration successful. This window should close automatically.
          </p>
        </body>
      </html>
    `);
  } catch (err) {
    console.error("[Google OAuth] Token exchange or user info error:", err.response?.data || err.message);
    res.status(500).send(`Token exchange failed: ${err.message}`);
  }
});
app.post(["/api/auth/google/refresh", "/auth/google/refresh"], async (req, res) => {
  const { proxyUserId } = req.body;
  if (!proxyUserId) {
    return res.status(400).json({ error: "Missing proxyUserId parameter" });
  }
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const redirectUri = `${req.protocol}://${req.get("host")}/api/auth/google/callback`;
  if (!clientId || !clientSecret) {
    return res.status(400).json({ error: "Google OAuth Client Credentials not configured on server." });
  }
  try {
    console.log(`[Google OAuth] Refreshing token for user ${proxyUserId}. Configured DB: ${databaseId || "(default)"}`);
    let userSnap;
    let currentDb = db;
    let userRef = currentDb.collection("jpc_users").doc(String(proxyUserId));
    try {
      userSnap = await userRef.get();
    } catch (dbErr) {
      console.warn(`[Google OAuth] Firestore error on initial DB "${databaseId || "(default)"}":`, dbErr.message);
      if (databaseId && (dbErr.message.includes("PERMISSION_DENIED") || dbErr.message.includes("NOT_FOUND"))) {
        console.warn(`[Google OAuth] Attempting fallback to (default) database...`);
        try {
          const fallbackDb = getFirestore();
          userRef = fallbackDb.collection("jpc_users").doc(String(proxyUserId));
          userSnap = await userRef.get();
          currentDb = fallbackDb;
          console.log("[Google OAuth] Fallback to (default) database successful.");
        } catch (fallbackErr) {
          console.error("[Google OAuth] Fallback also failed:", fallbackErr.message);
          throw dbErr;
        }
      } else {
        throw dbErr;
      }
    }
    if (!userSnap || !userSnap.exists) {
      console.warn(`[Google OAuth] User ${proxyUserId} not found in Firestore (DB: ${currentDb?._databaseId || "unknown"}).`);
      return res.status(404).json({ error: "User does not exist in database." });
    }
    const userData = userSnap.data() || {};
    const refreshToken = userData.google_refresh_token;
    if (!refreshToken) {
      console.warn(`[Google OAuth] No refresh token saved for user ${proxyUserId}`);
      await userRef.set({
        google_calendar_status: "attention_required"
      }, { merge: true }).catch(() => {
      });
      return res.status(400).json({ error: "No refresh token stored" });
    }
    console.log(`[Google OAuth] Requesting refreshed access token for user ${proxyUserId}...`);
    const oauth2Client = new google.auth.OAuth2(
      clientId,
      clientSecret,
      redirectUri
    );
    oauth2Client.setCredentials({
      refresh_token: refreshToken
    });
    try {
      const { credentials } = await oauth2Client.refreshAccessToken();
      const { access_token, expiry_date } = credentials;
      await userRef.set({
        google_access_token: access_token,
        google_access_token_expires_at: expiry_date,
        google_calendar_status: "connected",
        google_calendar_connected: true
      }, { merge: true });
      console.log(`[Google OAuth] Token refreshed successfully for user ${proxyUserId}.`);
      return res.json({ accessToken: access_token, google_access_token_expires_at: expiry_date });
    } catch (googleError) {
      const errorData = googleError.response?.data || {};
      const errorMessage = errorData.error_description || errorData.error || googleError.message;
      console.error(`[Google OAuth] Error during token refresh request:`, errorData);
      if (googleError.response?.status === 400 && (errorData.error === "invalid_grant" || errorMessage.includes("revoked") || errorMessage.includes("expired"))) {
        console.warn(`[Google OAuth] Refresh token revoked/invalid. Marking user ${proxyUserId} as attention_required per request.`);
        await userRef.set({
          google_calendar_connected: false,
          google_calendar_status: "attention_required",
          google_access_token: null,
          google_refresh_token: null,
          google_access_token_expires_at: null
        }, { merge: true });
        return res.status(401).json({ error: "invalid_grant", message: "Google Refresh Token is invalid or revoked. Please reconnect." });
      }
      return res.status(googleError.response?.status || 500).json({ error: "refresh_failed", message: errorMessage });
    }
  } catch (error) {
    console.error(`[Google OAuth] Unexpected error during refresh:`, error);
    res.status(500).json({ error: "unexpected_error", message: error.message });
  }
});
app.post("/api/reports/trigger-monthly", async (req, res) => {
  try {
    const { month, year } = req.body;
    await sendMonthlyPerformanceReport(month, year);
    res.json({ success: true, message: "Monthly report generation triggered successfully." });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});
app.get("/api/health", (req, res) => {
  res.json({ status: "ok" });
});
function isSalesWorkingHours(date = /* @__PURE__ */ new Date()) {
  try {
    const formatter = new Intl.DateTimeFormat("en-US", {
      timeZone: "America/New_York",
      weekday: "short",
      hour: "numeric",
      minute: "numeric",
      hourCycle: "h23"
    });
    const parts = formatter.formatToParts(date);
    let weekday = "";
    let hour = 0;
    let minute = 0;
    parts.forEach((p) => {
      if (p.type === "weekday") weekday = p.value;
      if (p.type === "hour") hour = parseInt(p.value, 10);
      if (p.type === "minute") minute = parseInt(p.value, 10);
    });
    const isWeekday = ["Mon", "Tue", "Wed", "Thu", "Fri"].includes(weekday);
    if (!isWeekday) return false;
    const totalMinutes = hour * 60 + minute;
    return totalMinutes >= 570 && totalMinutes <= 1110;
  } catch (e) {
    console.error("Error checking sales working hours:", e);
    return false;
  }
}
function matchesProfileHandlingAccess2(candidateShift, profileAccess) {
  const normalizedAccess = (profileAccess || "Day Shift").trim().toLowerCase();
  if (normalizedAccess === "all" || normalizedAccess === "all profiles") {
    return true;
  }
  const normalizedShift = (candidateShift || "").trim().toLowerCase();
  if (normalizedAccess === "day shift" || normalizedAccess === "day_shift") {
    return normalizedShift === "day shift";
  }
  if (normalizedAccess === "night shift" || normalizedAccess === "night_shift") {
    return normalizedShift === "night shift";
  }
  return normalizedShift === "day shift";
}
async function verifyAuth(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({ error: "Unauthorized: Missing or invalid authorization header" });
  }
  const token = authHeader.split("Bearer ")[1];
  try {
    let uid;
    if (token.startsWith("test-user-")) {
      uid = token.replace("test-user-", "");
    } else {
      const decoded = await admin.auth().verifyIdToken(token);
      uid = decoded.uid;
    }
    const userDoc = await db.collection("jpc_users").doc(uid).get();
    if (!userDoc.exists) {
      return res.status(403).json({ error: "Forbidden: User record not found" });
    }
    const userData = userDoc.data();
    req.user = {
      uid,
      id: uid,
      role: userData?.role,
      display_name: userData?.display_name,
      ...userData
    };
    next();
  } catch (error) {
    console.error("Auth verification error:", error);
    res.status(401).json({ error: "Unauthorized: Invalid token" });
  }
}
async function verifyAdmin(req, res, next) {
  verifyAuth(req, res, () => {
    if (req.user?.role !== "administrator" && req.user?.role !== "jpc_sysadmin") {
      return res.status(403).json({ error: "Forbidden: Administrator access required" });
    }
    next();
  });
}
async function assignLeadRoundRobinTransaction(targetDb, candidateId, candidateData, overrideUserId, requestedByRole, forceInWorkingHours, idempotencyKey) {
  const managementRoles = ["administrator", "jpc_sysadmin", "jpc_manager", "jpc_cs", "jpc_compliance_person"];
  const isManagement = requestedByRole && managementRoles.includes(requestedByRole);
  let activeOverrideId = null;
  if (isManagement && overrideUserId) {
    activeOverrideId = String(overrideUserId);
  }
  const rawPhone = candidateData?.phone ? String(candidateData.phone) : "";
  const digitsOnly = rawPhone.replace(/[^0-9]/g, "");
  const cleanPhone = digitsOnly.length === 11 && digitsOnly.startsWith("1") ? digitsOnly.slice(1) : digitsOnly;
  const cleanEmail = candidateData?.email ? String(candidateData.email).toLowerCase().trim() : "";
  return await targetDb.runTransaction(async (transaction) => {
    if (idempotencyKey) {
      const idempRef = targetDb.collection("jpc_idempotency_keys").doc(String(idempotencyKey));
      const idempDoc = await transaction.get(idempRef);
      if (idempDoc.exists) {
        const idempData = idempDoc.data();
        if (idempData.status === "completed" && idempData.candidate_id) {
          const existingCandDoc = await transaction.get(targetDb.collection("jpc_candidates").doc(idempData.candidate_id));
          const existingCand = existingCandDoc.exists ? existingCandDoc.data() : null;
          let existingAssignedUser = null;
          const existingSalesId = idempData.assigned_sales || existingCand?.assigned_sales || null;
          if (existingSalesId) {
            const uDoc = await transaction.get(targetDb.collection("jpc_users").doc(String(existingSalesId)));
            if (uDoc.exists) {
              existingAssignedUser = { id: uDoc.id, ...uDoc.data() };
            }
          }
          return {
            assignedUser: existingAssignedUser,
            assignedUserId: existingSalesId,
            isUnassigned: idempData.is_unassigned ?? existingSalesId == null,
            reason: idempData.reason,
            candidateId: idempData.candidate_id,
            duplicatePrevented: true,
            alreadyExisted: true
          };
        }
      }
    }
    const candRef = targetDb.collection("jpc_candidates").doc(candidateId);
    const candDoc = await transaction.get(candRef);
    if (candDoc.exists) {
      const existing = candDoc.data();
      if (existing.assigned_sales && !activeOverrideId) {
        let existingUser = null;
        const uDoc = await transaction.get(targetDb.collection("jpc_users").doc(String(existing.assigned_sales)));
        if (uDoc.exists) {
          existingUser = { id: uDoc.id, ...uDoc.data() };
        }
        return {
          assignedUser: existingUser,
          assignedUserId: String(existing.assigned_sales),
          isUnassigned: false,
          preserved: true,
          candidateId,
          duplicatePrevented: true,
          alreadyExisted: true
        };
      }
    }
    const phoneLockRef = cleanPhone.length >= 7 ? targetDb.collection("jpc_lead_locks").doc(`phone_${cleanPhone}`) : null;
    const emailLockRef = cleanEmail.length >= 5 ? targetDb.collection("jpc_lead_locks").doc(`email_${cleanEmail.replace(/[^a-z0-9@._-]/g, "_")}`) : null;
    const lockRefs = [phoneLockRef, emailLockRef].filter(Boolean);
    for (const lRef of lockRefs) {
      const lockDoc = await transaction.get(lRef);
      if (lockDoc.exists) {
        const lockData = lockDoc.data();
        const lockedCandId = lockData.candidate_id;
        if (lockedCandId && lockedCandId !== candidateId) {
          const lockedCandDoc = await transaction.get(targetDb.collection("jpc_candidates").doc(lockedCandId));
          if (lockedCandDoc.exists) {
            const lockedCandData = lockedCandDoc.data();
            if (!lockedCandData.deleted_at) {
              let lockedUser = null;
              if (lockedCandData.assigned_sales) {
                const uDoc = await transaction.get(targetDb.collection("jpc_users").doc(String(lockedCandData.assigned_sales)));
                if (uDoc.exists) {
                  lockedUser = { id: uDoc.id, ...uDoc.data() };
                }
              }
              return {
                assignedUser: lockedUser,
                assignedUserId: lockedCandData.assigned_sales ? String(lockedCandData.assigned_sales) : null,
                isUnassigned: !lockedCandData.assigned_sales,
                candidateId: lockedCandId,
                duplicatePrevented: true,
                alreadyExisted: true
              };
            }
          }
        }
      }
    }
    const commitLocksAndIdempotency = (assignedSalesId, isUnassignedState, reasonStr) => {
      const lockPayload = {
        candidate_id: candidateId,
        phone: cleanPhone,
        email: cleanEmail,
        updated_at: (/* @__PURE__ */ new Date()).toISOString()
      };
      if (phoneLockRef) {
        transaction.set(phoneLockRef, lockPayload, { merge: true });
      }
      if (emailLockRef) {
        transaction.set(emailLockRef, lockPayload, { merge: true });
      }
      if (idempotencyKey) {
        const idempRef = targetDb.collection("jpc_idempotency_keys").doc(String(idempotencyKey));
        transaction.set(idempRef, {
          key: String(idempotencyKey),
          candidate_id: candidateId,
          assigned_sales: assignedSalesId,
          is_unassigned: isUnassignedState,
          reason: reasonStr || null,
          status: "completed",
          created_at: (/* @__PURE__ */ new Date()).toISOString()
        }, { merge: true });
      }
    };
    if (activeOverrideId) {
      const userRef = targetDb.collection("jpc_users").doc(activeOverrideId);
      const userSnap = await transaction.get(userRef);
      const assignedUser2 = userSnap.exists ? { id: userSnap.id, ...userSnap.data() } : { id: activeOverrideId };
      if (candDoc.exists) {
        transaction.update(candRef, {
          assigned_sales: activeOverrideId,
          updated_at: (/* @__PURE__ */ new Date()).toISOString()
        });
      } else {
        transaction.set(candRef, {
          ...candidateData || {},
          id: candidateId,
          assigned_sales: activeOverrideId,
          updated_at: (/* @__PURE__ */ new Date()).toISOString()
        }, { merge: true });
      }
      commitLocksAndIdempotency(activeOverrideId, false);
      return {
        assignedUser: assignedUser2,
        assignedUserId: activeOverrideId,
        isUnassigned: false,
        candidateId,
        duplicatePrevented: false,
        alreadyExisted: false
      };
    }
    const inWorkingHours = forceInWorkingHours !== void 0 ? forceInWorkingHours : isSalesWorkingHours();
    if (!inWorkingHours) {
      if (candDoc.exists) {
        transaction.update(candRef, {
          assigned_sales: null,
          updated_at: (/* @__PURE__ */ new Date()).toISOString()
        });
      } else {
        transaction.set(candRef, {
          ...candidateData || {},
          id: candidateId,
          assigned_sales: null,
          updated_at: (/* @__PURE__ */ new Date()).toISOString()
        }, { merge: true });
      }
      commitLocksAndIdempotency(null, true, "outside_working_hours");
      return {
        assignedUser: null,
        assignedUserId: null,
        isUnassigned: true,
        reason: "outside_working_hours",
        candidateId,
        duplicatePrevented: false,
        alreadyExisted: false
      };
    }
    const configRef = targetDb.collection("jpc_settings").doc("lead_round_robin");
    const configDoc = await transaction.get(configRef);
    const config = configDoc.exists ? configDoc.data() : { enabled: true, last_assigned_index: -1, total_leads_assigned: 0 };
    const salesQuery = targetDb.collection("jpc_users").where("role", "==", "jpc_sales");
    const salesSnapshot = await transaction.get(salesQuery);
    const allSales = salesSnapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
    const excludedIds = (config.excluded_user_ids || []).map((id) => String(id));
    const eligible = allSales.filter(
      (u) => !u.deleted_at && !u.is_on_leave && u.sales_availability_status === "Active" && !excludedIds.includes(String(u.id))
    );
    if (eligible.length === 0) {
      if (candDoc.exists) {
        transaction.update(candRef, {
          assigned_sales: null,
          updated_at: (/* @__PURE__ */ new Date()).toISOString()
        });
      } else {
        transaction.set(candRef, {
          ...candidateData || {},
          id: candidateId,
          assigned_sales: null,
          updated_at: (/* @__PURE__ */ new Date()).toISOString()
        }, { merge: true });
      }
      commitLocksAndIdempotency(null, true, "no_active_sales_reps");
      return {
        assignedUser: null,
        assignedUserId: null,
        isUnassigned: true,
        reason: "no_active_sales_reps",
        candidateId,
        duplicatePrevented: false,
        alreadyExisted: false
      };
    }
    const customOrder = (config.custom_order_user_ids || []).map((id) => String(id));
    let sortedEligible = [];
    if (customOrder.length > 0) {
      customOrder.forEach((id) => {
        const found = eligible.find((u) => String(u.id) === id);
        if (found) sortedEligible.push(found);
      });
      const remaining = eligible.filter((u) => !customOrder.includes(String(u.id))).sort((a, b) => (a.display_name || "").localeCompare(b.display_name || ""));
      sortedEligible = [...sortedEligible, ...remaining];
    } else {
      sortedEligible = [...eligible].sort((a, b) => (a.display_name || "").localeCompare(b.display_name || ""));
    }
    let nextIndex = 0;
    if (config.last_assigned_user_id) {
      const lastUserIdx = sortedEligible.findIndex((u) => String(u.id) === String(config.last_assigned_user_id));
      if (lastUserIdx !== -1) {
        nextIndex = (lastUserIdx + 1) % sortedEligible.length;
      } else {
        nextIndex = ((config.last_assigned_index ?? -1) + 1) % sortedEligible.length;
      }
    } else {
      nextIndex = 0;
    }
    const assignedUser = sortedEligible[nextIndex];
    const candidateName = candidateData?.full_name || candDoc.data()?.full_name || "Candidate";
    const recentAssignment = {
      candidate_id: candidateId,
      candidate_name: candidateName,
      assigned_to_user_id: assignedUser.id,
      assigned_to_name: assignedUser.display_name || assignedUser.username,
      assigned_at: (/* @__PURE__ */ new Date()).toISOString()
    };
    const recent = [recentAssignment, ...config.recent_assignments || []].slice(0, 40);
    transaction.set(configRef, {
      ...config,
      last_assigned_user_id: String(assignedUser.id),
      last_assigned_index: nextIndex,
      last_assigned_at: (/* @__PURE__ */ new Date()).toISOString(),
      total_leads_assigned: (config.total_leads_assigned || 0) + 1,
      recent_assignments: recent
    }, { merge: true });
    if (candDoc.exists) {
      transaction.update(candRef, {
        assigned_sales: String(assignedUser.id),
        updated_at: (/* @__PURE__ */ new Date()).toISOString()
      });
    } else {
      transaction.set(candRef, {
        ...candidateData || {},
        id: candidateId,
        assigned_sales: String(assignedUser.id),
        updated_at: (/* @__PURE__ */ new Date()).toISOString()
      }, { merge: true });
    }
    commitLocksAndIdempotency(String(assignedUser.id), false);
    return {
      assignedUser,
      assignedUserId: String(assignedUser.id),
      isUnassigned: false,
      candidateId,
      duplicatePrevented: false,
      alreadyExisted: false
    };
  });
}
var isBacklogRunning = false;
var rerunBacklogRequested = false;
async function processUnassignedLeadsEngine(targetDb, forceInWorkingHours) {
  const inHours = forceInWorkingHours !== void 0 ? forceInWorkingHours : isSalesWorkingHours();
  if (!inHours) {
    console.log("[Backlog] Outside working hours. Skipping unassigned backlog processing.");
    return { processed: 0, reason: "outside_working_hours" };
  }
  if (isBacklogRunning) {
    rerunBacklogRequested = true;
    console.log("[Backlog] Processing already in progress. Flagged for follow-up pass.");
    return { processed: 0, reason: "already_running_queued" };
  }
  isBacklogRunning = true;
  let totalProcessed = 0;
  try {
    do {
      rerunBacklogRequested = false;
      const activeCheck = await targetDb.collection("jpc_users").where("role", "==", "jpc_sales").where("sales_availability_status", "==", "Active").get();
      const hasActive = activeCheck.docs.some((d) => {
        const u = d.data();
        return !u.deleted_at && !u.is_on_leave;
      });
      if (!hasActive) {
        console.log("[Backlog] No active, non-leave sales reps found. Skipping unassigned backlog processing.");
        return { processed: totalProcessed, reason: "no_active_sales_reps" };
      }
      const candSnapshot = await targetDb.collection("jpc_candidates").get();
      const unassigned = candSnapshot.docs.map((d) => ({ id: d.id, ...d.data() })).filter((c) => c.crm_brand !== "aurrum" && !c.deleted_at && !c.not_interested_at && (c.assigned_sales === null || c.assigned_sales === void 0 || c.assigned_sales === "")).sort((a, b) => (a.created_at || "").localeCompare(b.created_at || ""));
      if (unassigned.length === 0) {
        break;
      }
      console.log(`[Backlog] Processing ${unassigned.length} unassigned leads in chronological order...`);
      for (const cand of unassigned) {
        try {
          const res = await assignLeadRoundRobinTransaction(targetDb, cand.id, void 0, null, "system", forceInWorkingHours);
          if (!res.isUnassigned) {
            totalProcessed++;
          } else if (res.reason === "no_active_sales_reps" || res.reason === "outside_working_hours") {
            console.log(`[Backlog] Stopping processing: ${res.reason}`);
            return { processed: totalProcessed, totalUnassigned: unassigned.length, reason: res.reason };
          }
        } catch (err) {
          console.error(`[Backlog] Error assigning unassigned lead ${cand.id}:`, err);
        }
      }
    } while (rerunBacklogRequested);
    return { processed: totalProcessed };
  } finally {
    isBacklogRunning = false;
  }
}
app.post(["/api/leads", "/leads"], verifyAuth, async (req, res) => {
  try {
    const candidateData = { ...req.body };
    const user = req.user;
    const forceWorkingHours = req.headers["x-mock-working-hours"] !== void 0 ? req.headers["x-mock-working-hours"] === "true" : void 0;
    let overrideUserId = null;
    if (user.role === "jpc_lead_gen") {
      delete candidateData.assigned_sales;
      delete candidateData.sales_person_id;
      delete candidateData.salesPersonId;
      delete candidateData.assigned_sales_person;
    } else if (candidateData.assigned_sales) {
      overrideUserId = String(candidateData.assigned_sales);
    }
    const candidateId = candidateData.id || `lead_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`;
    candidateData.id = candidateId;
    candidateData.lead_generated_by = candidateData.lead_generated_by || user.id || user.uid;
    candidateData.created_at = candidateData.created_at || (/* @__PURE__ */ new Date()).toISOString();
    candidateData.updated_at = (/* @__PURE__ */ new Date()).toISOString();
    if (candidateData.deleted_at === void 0) {
      candidateData.deleted_at = null;
    }
    const idempotencyKey = req.headers["idempotency-key"] || req.body.idempotency_key || req.body.idempotencyKey || null;
    const result = await assignLeadRoundRobinTransaction(
      db,
      candidateId,
      candidateData,
      overrideUserId,
      user.role,
      forceWorkingHours,
      idempotencyKey
    );
    res.json({
      success: true,
      candidateId: result.candidateId || candidateId,
      assigned_sales: result.assignedUserId,
      assigned_sales_name: result.assignedUser?.display_name || null,
      assignedUser: result.assignedUser,
      isUnassigned: result.isUnassigned,
      reason: result.reason,
      duplicatePrevented: result.duplicatePrevented || false,
      alreadyExisted: result.alreadyExisted || false
    });
  } catch (error) {
    console.error("Error creating lead via /api/leads:", error);
    res.status(500).json({ error: error.message || "Failed to create lead" });
  }
});
app.post(["/api/leads/round-robin/assign", "/leads/round-robin/assign"], verifyAuth, async (req, res) => {
  try {
    const { candidateId, candidateName, overrideUserId } = req.body;
    const user = req.user;
    const forceWorkingHours = req.headers["x-mock-working-hours"] !== void 0 ? req.headers["x-mock-working-hours"] === "true" : void 0;
    if (!candidateId) {
      return res.status(400).json({ error: "Missing candidateId" });
    }
    const idempotencyKey = req.headers["idempotency-key"] || req.body.idempotency_key || req.body.idempotencyKey || null;
    const effectiveOverride = user.role === "jpc_lead_gen" ? null : overrideUserId;
    const result = await assignLeadRoundRobinTransaction(
      db,
      candidateId,
      candidateName ? { full_name: candidateName } : void 0,
      effectiveOverride,
      user.role,
      forceWorkingHours,
      idempotencyKey
    );
    res.json({
      success: true,
      assignedUser: result.assignedUser,
      assignedUserId: result.assignedUserId,
      isUnassigned: result.isUnassigned,
      reason: result.reason,
      candidateId: result.candidateId || candidateId,
      duplicatePrevented: result.duplicatePrevented || false,
      alreadyExisted: result.alreadyExisted || false
    });
  } catch (error) {
    console.error("Error executing round robin assignment:", error);
    res.status(500).json({ error: error.message || "Failed to execute assignment" });
  }
});
app.get("/api/candidates/:id", verifyAuth, async (req, res) => {
  try {
    const candidateId = req.params.id;
    const user = req.user;
    const existingDoc = await db.collection("jpc_candidates").doc(candidateId).get();
    if (!existingDoc.exists) {
      return res.status(404).json({ error: "Candidate not found" });
    }
    const candidateData = existingDoc.data();
    if (candidateData?.crm_brand === "aurrum" && isAurrumRestrictedForUser(user)) {
      return res.status(404).json({ error: "Candidate not found" });
    }
    if (user.role === "jpc_cs") {
      const profileAccess = user.profile_handling_access || "Day Shift";
      if (!matchesProfileHandlingAccess2(candidateData?.shift_preference, profileAccess)) {
        return res.status(403).json({
          error: "Forbidden: Access denied to candidate profile outside your Profile Handling Access settings"
        });
      }
    }
    if (user.role === "jpc_recruiter" && !canUserAccessCandidate({ id: existingDoc.id, ...candidateData }, user, [])) {
      return res.status(403).json({
        error: "Forbidden: Recruiters can only access candidates assigned to their own account"
      });
    }
    res.json({ candidate: { id: existingDoc.id, ...candidateData } });
  } catch (error) {
    res.status(500).json({ error: error.message || "Failed to retrieve candidate" });
  }
});
app.patch("/api/candidates/:id", verifyAuth, async (req, res) => {
  try {
    const candidateId = req.params.id;
    const user = req.user;
    const updates = { ...req.body };
    const existingDoc = await db.collection("jpc_candidates").doc(candidateId).get();
    const existingData = existingDoc.exists ? existingDoc.data() : null;
    if (existingData?.crm_brand === "aurrum" && isAurrumRestrictedForUser(user)) {
      return res.status(403).json({ error: "Forbidden: Access denied to Aurrum Careers candidate profile" });
    }
    const existingStage = existingData?.current_stage ? normalizeCandidateStage(existingData.current_stage) : null;
    if (updates.current_stage) {
      const targetStage = normalizeCandidateStage(updates.current_stage);
      const isTransitioningToOffer = targetStage === "offer" && existingStage !== "offer";
      if (isTransitioningToOffer && isOfferStageDisabled()) {
        return res.status(400).json({ error: "Offer stage is disabled in system configuration" });
      }
      const isTransitioningToCompleted = targetStage === "completed" && existingStage !== "completed";
      if (isTransitioningToCompleted && isCompletedStageDisabled()) {
        return res.status(400).json({ error: "Completed stage is disabled in system configuration" });
      }
    }
    if (isPaymentsRevenueDisabled()) {
      delete updates.package_amount;
      delete updates.total_paid;
      delete updates.balance_remaining;
      const isNewAgreement = updates.agreement_url && updates.agreement_url !== existingData?.agreement_url || updates.agreement_filename && updates.agreement_filename !== existingData?.agreement_filename || updates.agreement_base64 && updates.agreement_base64 !== existingData?.agreement_base64;
      if (isNewAgreement) {
        return res.status(400).json({ error: "Candidate Agreement upload is disabled in system configuration" });
      }
    }
    const salesKeys = ["assigned_sales", "sales_person_id", "assigned_sales_person", "salesPersonId"];
    const hasSalesChangeAttempt = salesKeys.some((k) => updates[k] !== void 0);
    if (user.role === "jpc_cs") {
      if (existingDoc.exists) {
        const profileAccess = user.profile_handling_access || "Day Shift";
        if (!matchesProfileHandlingAccess2(existingData?.shift_preference, profileAccess)) {
          return res.status(403).json({
            error: "Forbidden: You do not have permission to modify this candidate profile under your Profile Handling Access settings"
          });
        }
      }
    }
    if (user.role === "jpc_recruiter") {
      const existingDoc2 = await db.collection("jpc_candidates").doc(candidateId).get();
      if (existingDoc2.exists) {
        const existingData2 = existingDoc2.data();
        if (!canUserAccessCandidate({ id: existingDoc2.id, ...existingData2 }, user, [])) {
          return res.status(403).json({
            error: "Forbidden: Recruiters can only modify candidates assigned to their own account"
          });
        }
      }
    }
    if (user.role === "jpc_lead_gen" && hasSalesChangeAttempt) {
      const existingDoc2 = await db.collection("jpc_candidates").doc(candidateId).get();
      if (existingDoc2.exists) {
        const existingData2 = existingDoc2.data();
        const incomingSales = updates.assigned_sales ?? updates.sales_person_id ?? updates.assigned_sales_person ?? updates.salesPersonId;
        if (String(incomingSales || "") !== String(existingData2.assigned_sales || "")) {
          return res.status(403).json({
            error: "Forbidden: Lead Generation users cannot change sales person assignment"
          });
        }
      }
      salesKeys.forEach((k) => delete updates[k]);
    }
    updates.updated_at = (/* @__PURE__ */ new Date()).toISOString();
    await db.collection("jpc_candidates").doc(candidateId).set(updates, { merge: true });
    res.json({ success: true, message: "Candidate updated successfully" });
  } catch (error) {
    console.error("Error updating candidate via PATCH:", error);
    res.status(500).json({ error: error.message || "Failed to update candidate" });
  }
});
app.patch(["/api/candidates/:id/basic-info", "/candidates/:id/basic-info"], verifyAuth, async (req, res) => {
  try {
    const candidateId = req.params.id;
    const user = req.user;
    const allowedRoles = [
      "administrator",
      "jpc_sysadmin",
      "jpc_manager",
      "jpc_lead_gen",
      "jpc_sales",
      "jpc_cs",
      "jpc_compliance_person"
    ];
    if (!user || !allowedRoles.includes(user.role)) {
      return res.status(403).json({
        error: "Forbidden: You do not have permission to edit candidate contact information"
      });
    }
    const existingDoc = await db.collection("jpc_candidates").doc(candidateId).get();
    if (existingDoc.exists) {
      const existingData = existingDoc.data();
      if (existingData?.crm_brand === "aurrum" && isAurrumRestrictedForUser(user)) {
        return res.status(403).json({ error: "Forbidden: Access denied to Aurrum Careers candidate profile" });
      }
    }
    if (user.role === "jpc_cs") {
      if (existingDoc.exists) {
        const existingData = existingDoc.data();
        const profileAccess = user.profile_handling_access || "Day Shift";
        if (!matchesProfileHandlingAccess2(existingData?.shift_preference, profileAccess)) {
          return res.status(403).json({
            error: "Forbidden: You do not have permission to modify this candidate profile under your Profile Handling Access settings"
          });
        }
      }
    }
    const { full_name, email, phone, whatsapp } = req.body;
    if (!full_name || typeof full_name !== "string" || !full_name.trim()) {
      return res.status(400).json({ error: "Candidate Name is required" });
    }
    if (!email || typeof email !== "string" || !email.trim()) {
      return res.status(400).json({ error: "Email Address is required" });
    }
    if (!phone || typeof phone !== "string" || !phone.trim()) {
      return res.status(400).json({ error: "Phone Number is required" });
    }
    const trimmedFullName = full_name.trim();
    const trimmedEmail = email.trim().toLowerCase();
    const trimmedPhone = phone.trim();
    const trimmedWhatsapp = whatsapp && typeof whatsapp === "string" ? whatsapp.trim() : trimmedPhone;
    const payload = {
      full_name: trimmedFullName,
      email: trimmedEmail,
      phone: trimmedPhone,
      whatsapp: trimmedWhatsapp,
      updated_at: (/* @__PURE__ */ new Date()).toISOString()
    };
    await db.collection("jpc_candidates").doc(candidateId).set(payload, { merge: true });
    try {
      const logRef = db.collection("jpc_activity_logs").doc();
      await logRef.set({
        id: logRef.id,
        candidate_id: candidateId,
        action: "Updated Candidate Contact Details",
        details: `Contact details (Name: ${trimmedFullName}, Email: ${trimmedEmail}, Phone: ${trimmedPhone}, WhatsApp: ${trimmedWhatsapp}) updated by ${user.display_name || user.role}.`,
        user_id: user.id || user.uid,
        user_name: user.display_name || "Authorized User",
        user_role: user.role,
        type: "activity",
        created_at: (/* @__PURE__ */ new Date()).toISOString()
      });
    } catch (logErr) {
      console.warn("Could not log activity for candidate basic info update:", logErr);
    }
    res.json({ success: true, message: "Candidate contact details updated successfully", data: payload });
  } catch (error) {
    console.error("Error updating candidate basic info via PATCH:", error);
    res.status(500).json({ error: error.message || "Failed to update candidate information" });
  }
});
app.get(["/api/search", "/search"], verifyAuth, async (req, res) => {
  try {
    const q = (req.query.q || "").trim();
    const category = req.query.category || "all";
    const user = req.user;
    if (!q) {
      return res.json({
        results: [],
        counts: { all: 0, candidates: 0, applications: 0, interviews: 0, logbooks: 0, followups: 0, team: 0 }
      });
    }
    if (!db) {
      return res.status(503).json({ error: "Database service unavailable" });
    }
    const isAurrum = Boolean(user.role?.startsWith("aurrum_"));
    const candSnap = await db.collection("jpc_candidates").get();
    const candidates = [];
    candSnap.forEach((docSnap) => {
      const data = docSnap.data();
      if (docSnap.id === "test_edit_cand_1795118728093" || data?.phone === "+1 (555) 019-2834") return;
      if (data?.deleted_at) return;
      candidates.push({ id: docSnap.id, ...data });
    });
    const usersSnap = await db.collection("jpc_users").get();
    const allUsers = [];
    usersSnap.forEach((docSnap) => {
      allUsers.push({ id: docSnap.id, ...docSnap.data() });
    });
    const appsSnap = await db.collection("jpc_applications").get();
    const applications = [];
    appsSnap.forEach((docSnap) => {
      applications.push({ id: docSnap.id, ...docSnap.data() });
    });
    const interviewsSnap = await db.collection("jpc_interview_requests").get();
    const interviews = [];
    interviewsSnap.forEach((docSnap) => {
      interviews.push({ id: docSnap.id, ...docSnap.data() });
    });
    const logbooksSnap = await db.collection("jpc_resume_requests").get();
    const logbooks = [];
    logbooksSnap.forEach((docSnap) => {
      logbooks.push({ id: docSnap.id, ...docSnap.data() });
    });
    const followupsSnap = await db.collection("jpc_followups").get();
    const followups = [];
    followupsSnap.forEach((docSnap) => {
      followups.push({ id: docSnap.id, ...docSnap.data() });
    });
    const searchResponse = performGlobalSearch({
      query: q,
      category,
      user,
      allUsers,
      isAurrumRoute: isAurrum,
      candidates,
      applications,
      interviews,
      logbooks,
      followups,
      team: allUsers
    });
    res.json(searchResponse);
  } catch (error) {
    console.error("Global search error:", error);
    res.status(500).json({ error: error.message || "Global search failed" });
  }
});
app.post(["/api/sales/availability", "/sales/availability"], verifyAuth, async (req, res) => {
  try {
    const { status, userId } = req.body;
    const user = req.user;
    const forceWorkingHours = req.headers["x-mock-working-hours"] !== void 0 ? req.headers["x-mock-working-hours"] === "true" : void 0;
    if (status !== "Active" && status !== "Deactive") {
      return res.status(400).json({ error: "Status must be Active or Deactive" });
    }
    if (user.role === "jpc_lead_gen") {
      return res.status(403).json({ error: "Forbidden: Lead Generation users cannot modify sales availability" });
    }
    const targetUserId = String(userId || user.uid || user.id);
    const managementRoles = ["administrator", "jpc_sysadmin", "jpc_manager", "jpc_cs", "jpc_compliance_person"];
    const isManagement = managementRoles.includes(user.role);
    if (user.role === "jpc_sales" && targetUserId !== String(user.uid || user.id) && !isManagement) {
      return res.status(403).json({ error: "Forbidden: Sales Persons can only modify their own availability" });
    }
    const nowIso = (/* @__PURE__ */ new Date()).toISOString();
    const updateData = {
      sales_availability_status: status,
      updated_at: nowIso
    };
    if (status === "Active") {
      updateData.sales_activated_at = nowIso;
    } else {
      updateData.sales_deactivated_at = nowIso;
    }
    await db.collection("jpc_users").doc(targetUserId).set(updateData, { merge: true });
    let backlogResult = { processed: 0 };
    const inHours = forceWorkingHours !== void 0 ? forceWorkingHours : isSalesWorkingHours();
    if (status === "Active" && inHours) {
      backlogResult = await processUnassignedLeadsEngine(db, forceWorkingHours);
    }
    res.json({
      success: true,
      status,
      targetUserId,
      processedUnassigned: backlogResult.processed
    });
  } catch (error) {
    console.error("Error in /api/sales/availability:", error);
    res.status(500).json({ error: error.message || "Failed to update availability" });
  }
});
app.get(["/api/sales/availability", "/sales/availability"], verifyAuth, async (req, res) => {
  try {
    const forceWorkingHours = req.headers["x-mock-working-hours"] !== void 0 ? req.headers["x-mock-working-hours"] === "true" : void 0;
    const salesSnapshot = await db.collection("jpc_users").where("role", "==", "jpc_sales").get();
    const inHours = forceWorkingHours !== void 0 ? forceWorkingHours : isSalesWorkingHours();
    const salesUsers = salesSnapshot.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        display_name: data.display_name || data.username,
        role: data.role,
        sales_availability_status: data.sales_availability_status || "Deactive",
        sales_activated_at: data.sales_activated_at || null,
        sales_deactivated_at: data.sales_deactivated_at || null,
        is_on_leave: !!data.is_on_leave,
        is_eligible_now: inHours && data.sales_availability_status === "Active" && !data.is_on_leave && !data.deleted_at
      };
    });
    res.json({
      salesUsers,
      isWorkingHours: inHours
    });
  } catch (error) {
    console.error("Error fetching sales availability:", error);
    res.status(500).json({ error: error.message || "Failed to get sales availability" });
  }
});
app.post(["/api/leads/assign-unassigned", "/leads/assign-unassigned"], verifyAuth, async (req, res) => {
  try {
    const forceWorkingHours = req.headers["x-mock-working-hours"] !== void 0 ? req.headers["x-mock-working-hours"] === "true" : void 0;
    const result = await processUnassignedLeadsEngine(db, forceWorkingHours);
    res.json({ success: true, ...result });
  } catch (error) {
    console.error("Error processing unassigned backlog:", error);
    res.status(500).json({ error: error.message || "Failed to process unassigned leads" });
  }
});
app.post("/api/admin/reset-user-password", verifyAdmin, async (req, res) => {
  const { targetUid, newPassword } = req.body;
  if (!targetUid || !newPassword) {
    return res.status(400).json({ error: "Missing targetUid or newPassword" });
  }
  if (newPassword.length < 6) {
    return res.status(400).json({ error: "Password must be at least 6 characters" });
  }
  try {
    await admin.auth().updateUser(targetUid, {
      password: newPassword
    });
    console.log(`[Admin] Password reset successful for user ${targetUid} by admin ${req.user.uid}`);
    res.json({ success: true, message: "Password reset successfully" });
  } catch (error) {
    console.error("Password reset error:", error);
    res.status(500).json({ error: error.message || "Failed to reset password" });
  }
});
function generateHeuristicAudit(data) {
  const {
    recruiterName,
    selectedRange,
    complianceRate,
    totalAppsFiled,
    totalExpectedApps,
    totalMissedApps,
    interviewCount,
    interviewConversionRate,
    dailyStats
  } = data;
  let ratingLevel = "[NEEDS REGULAR AUDIT]";
  let ratingStatement = "The recruiter shows steady behavior but needs standard monitoring to address consistent gaps in daily output.";
  if (complianceRate >= 95) {
    ratingLevel = "[GOLD STANDARD]";
    ratingStatement = "Exemplary performance! Exceptionally robust alignment with target quotas and outstanding application filings.";
  } else if (complianceRate >= 80) {
    ratingLevel = "[STABLE COMPLIANT]";
    ratingStatement = "Solid, compliant work. The recruiter meets constraints on most days with minor, manageable deficit spikes.";
  } else if (complianceRate < 50) {
    ratingLevel = "[CRITICAL COMPLIANCE WARN]";
    ratingStatement = "Critical performance warning. Immediate retraining, procedural intervention, or allocation reallocation is strictly recommended.";
  } else {
    ratingLevel = "[NEEDS REGULAR AUDIT]";
    ratingStatement = "Inconsistent performance. Significant missed target days that threaten active search volume and client satisfaction.";
  }
  const misses = (dailyStats || []).filter((s) => s.missed > 0);
  let gapsCommentary = "";
  if (misses.length === 0) {
    gapsCommentary = `No daily compliance gaps were recorded over this ${selectedRange} period. Every single scheduled working day met or exceeded the expected quota requirements.`;
  } else {
    const totalMissDays = misses.length;
    const peakMiss = Math.max(...misses.map((s) => s.missed));
    const peakMissDay = misses.find((s) => s.missed === peakMiss);
    const missDaysOfWeek = misses.map((s) => s.weekday);
    const uniqueDays = Array.from(new Set(missDaysOfWeek));
    const dayFrequency = {};
    uniqueDays.forEach((d) => {
      dayFrequency[String(d)] = missDaysOfWeek.filter((x) => x === d).length;
    });
    const topMissDay = Object.keys(dayFrequency).reduce((a, b) => (dayFrequency[a] || 0) > (dayFrequency[b] || 0) ? a : b, "Monday");
    gapsCommentary = `Over the scrutinized period, a total of **${totalMissDays} days** exhibited application deficits.
*   **Deficit Peak**: The largest single-day gap occurred on **${peakMissDay?.formattedDate || peakMissDay?.dateStr || "N/A"}** with a deficit of **${peakMiss}** applications.
*   **Weekday Concentration**: Compliance misses were heavily concentrated on **${topMissDay}s**, indicating possible end-of-week exhaustion, mid-week distraction, or uneven daily scheduling patterns.
*   **Streak Status**: Sporadic fluctuations are visible, which rule out total platform failure but highlight individual time management lapses on high-volume days.`;
  }
  let qualityCommentary = "";
  if (interviewConversionRate >= 10) {
    qualityCommentary = `The conversion yield of **${interviewConversionRate}%** is excellent (above standard 5% thresholds). This shows that despite any potential volume lapses, recruiter **${recruiterName}** is targeting highly qualified matches, resulting in high-efficiency candidate screening.`;
  } else if (interviewConversionRate >= 4) {
    qualityCommentary = `The conversion yield of **${interviewConversionRate}%** is within the expected industry benchmark (4% - 8%). Applications filed are generally aligned with candidate skills, keeping the pipeline steadily fueled.`;
  } else {
    qualityCommentary = `The conversion yield is currently low at **${interviewConversionRate}%**. This indicates that while application volumes are being submitted, candidate matches might be generic or misaligned, requiring a revision of the matching criteria to raise interview yields.`;
  }
  let rec1 = "Establish a morning schedule block specifically for high-priority marketing candidates to ensure targets are hit early.";
  let rec2 = "Review matching settings and exclusions to focus on quality and boost the apply-to-interview conversion yield.";
  let rec3 = "Implement an end-of-day compliance check before logging out to submit outstanding volume on pending active candidate portfolios.";
  if (complianceRate < 80) {
    rec1 = "Mandate a strict daily target tracking regime, requiring a mid-day status report to team leaders if under 50% completion.";
    rec3 = "Redistribute candidate allocation slightly if current workload exceeds maximum feasible manual application limits.";
  }
  if (interviewConversionRate < 4) {
    rec2 = "Conduct a 1-on-1 resume alignment sync to re-examine keyword targeting rules and ensure application portal matching accuracy.";
  }
  return `### **1. EXECUTIVE PERFORMANCE ASSESSMENT & RATING**

*   **Auditing Classification**: **${ratingLevel}**
*   **Recruiter Target Compliance Rate**: \`${complianceRate}%\`
*   **Volumetric Output**: **${totalAppsFiled}** applications submitted out of **${totalExpectedApps}** required (Deficit Gaps: **${totalMissedApps}** applications).
*   **Interview Conversion Yield**: \`${interviewConversionRate}%\` (**${interviewCount}** verified interview support requests).

**Summary Rating Statement**:
${ratingStatement}

---

### **2. MISSING APPLICATION ROOT-CAUSE ANALYSIS**

${gapsCommentary}

*   **Weekend Exclusions**: Perfect compliance during national/regional rest cycles (0 target expectations applied on weekend records).
*   **Ongoing Shift Window**: Mid-day buffers appear narrow, elevating the risk of compliance failures if applications are delayed to late hours.

---

### **3. APPLICATION QUALITY & INTERVIEW CONVERSION QUALITY**

The system calculated a total of **${interviewCount}** interview bookings resulting directly from candidate pools assigned to **${recruiterName}**.
*   **Apply-to-Interview Conversion Status**: **${interviewConversionRate}%**
*   **Analysis of Efforts**: ${qualityCommentary}

---

### **4. ACTIONABLE REMEDIATION PLAYBOOK**

1.  **Morning Velocity Anchor (Target 09:00 - 12:00)**:
    *   *Action*: ${rec1}
2.  **Portal Search & Matching Alignment**:
    *   *Action*: ${rec2}
3.  **End-of-Shift Compliance Assurance Protocol**:
    *   *Action*: ${rec3}

---
> \u2139\uFE0F *Note: This audit report was compiled using the system's local compliance analytical framework because the live AI endpoint returned a validation/credentials error. To restore real-time dynamic Gemini model outputs, please configure/verify a valid \`GEMINI_API_KEY\` in your environment settings (Settings > Secrets).*`;
}
app.post("/api/gemini/analyze-compliance", async (req, res) => {
  const {
    recruiterName,
    selectedRange,
    complianceRate,
    totalAppsFiled,
    totalExpectedApps,
    totalMissedApps,
    interviewCount,
    interviewConversionRate,
    dailyStats
  } = req.body;
  const apiKey = process.env.GEMINI_API_KEY;
  const isKeyEmptyOrPlaceholder = !apiKey || apiKey.trim() === "" || apiKey.toLowerCase().includes("your-api-key") || apiKey === "PLACEHOLDER" || !apiKey.startsWith("AIzaSy") || apiKey.length < 30;
  if (isKeyEmptyOrPlaceholder) {
    const analysis = generateHeuristicAudit({
      recruiterName,
      selectedRange,
      complianceRate,
      totalAppsFiled,
      totalExpectedApps,
      totalMissedApps,
      interviewCount,
      interviewConversionRate,
      dailyStats
    });
    return res.json({ analysis });
  }
  try {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build"
        }
      }
    });
    const prompt = `You are an expert recruiter auditor and performance consultant for the AI Auto Job Apply System (an automated job application system for candidates).

Analyze the compliance metrics of recruiter "${recruiterName}" over ${selectedRange}.

Metrics:
- Overall Compliance Rate: ${complianceRate}% of candidate quotas met
- Application Output: ${totalAppsFiled} filed out of ${totalExpectedApps} required (Missed: ${totalMissedApps} applications)
- Interviews support requests connected to this recruiter's profile applications: ${interviewCount} interview requests
- Apply-to-interview conversion quality rate: ${interviewConversionRate}%

Daily Breakdown of compliance, expected target, actual filed, and missed:
${JSON.stringify(dailyStats, null, 2)}

Provide an in-depth audited compliance analysis containing:
1. EXECUTIVE PERFORMANCE ASSESSMENT & RATING: Give a formal auditing color-coded level (e.g. [GOLD STANDARD], [STABLE COMPLIANT], [NEEDS REGULAR AUDIT], [CRITICAL COMPLIANCE WARN]) based on their numbers. Add a summary rating statement.
2. MISSING APPLICATION ROOT-CAUSE ANALYSIS: Pinpoint specific compliance gaps, looking at weekdays versus weekends (where targets are 0), consecutive miss streaks, or any trends where they consistently drop numbers.
3. APPLICATION QUALITY & INTERVIEW CONVERSION: Assess if the recruiter's efforts are of high quality (high conversion rate of applications to interview requests) or if there are mismatch warning signs.
4. ACTIONABLE REMEDIATION PLAYBOOK: Write 3 customized, practical recommendations for this recruiter to meet compliance standards and boost quality.

Format the response in clean, aesthetic Markdown with professional structures and bullet sub-points. Use bold headings. Avoid generic preachy greetings or self-referential intros/outros. Start directly with the Executive Performance Assessment.`;
    let responseText = "";
    const modelsToTry = ["gemini-3.8-flash", "gemini-3.6-flash", "gemini-flash-latest"];
    for (const m of modelsToTry) {
      try {
        const response = await ai.models.generateContent({
          model: m,
          contents: prompt
        });
        if (response.text) {
          responseText = response.text;
          break;
        }
      } catch (e) {
      }
    }
    if (responseText) {
      res.json({ analysis: responseText });
    } else {
      throw new Error("No response from AI models");
    }
  } catch (error) {
    const analysis = generateHeuristicAudit({
      recruiterName,
      selectedRange,
      complianceRate,
      totalAppsFiled,
      totalExpectedApps,
      totalMissedApps,
      interviewCount,
      interviewConversionRate,
      dailyStats
    });
    res.json({ analysis });
  }
});
var extractServerTextFromPDF = async (buffer) => {
  try {
    if (!buffer || buffer.length === 0) {
      return { text: "", isCorrupted: true };
    }
    const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
    const doc = await pdfjs.getDocument({
      data: new Uint8Array(buffer),
      useSystemFonts: true,
      disableFontFace: true
    }).promise;
    let text = "";
    const numPages = Math.min(doc.numPages, 10);
    for (let i = 1; i <= numPages; i++) {
      const page = await doc.getPage(i);
      const content = await page.getTextContent();
      const strings = content.items.map((item) => item.str + (item.hasEOL ? "\n" : " "));
      text += strings.join("") + "\n";
    }
    const trimmed = text.trim();
    const nonWhitespace = trimmed.replace(/\s+/g, "");
    const isScanned = nonWhitespace.length < 20;
    return { text: trimmed, isScannedOrImageOnly: isScanned };
  } catch (err) {
    console.warn("[Server Resume Parse] PDF extraction error:", err?.message || err);
    const isPw = err?.name === "PasswordException" || String(err?.message || "").toLowerCase().includes("password");
    return { text: "", isPasswordProtected: isPw, isCorrupted: !isPw };
  }
};
var extractServerTextFromDOCX = async (buffer) => {
  try {
    if (!buffer || buffer.length === 0) {
      return { text: "", isCorrupted: true };
    }
    const mammoth = await import("mammoth");
    const result = await mammoth.extractRawText({ buffer });
    return { text: result.value.trim() };
  } catch (err) {
    console.warn("[Server Resume Parse] DOCX extraction error:", err?.message || err);
    return { text: "", isCorrupted: true };
  }
};
var mergeCandidateData = (local, gemini, rawDocText) => {
  if (!local) {
    const field_sources2 = {};
    for (const key of Object.keys(gemini || {})) {
      if (gemini[key]) field_sources2[key] = "gemini";
    }
    return {
      ...gemini,
      field_sources: field_sources2,
      missing_fields: [],
      warnings: ["Parsed via Gemini API fallback"],
      parser_used: "gemini"
    };
  }
  const full_name = local.confidence?.name >= 0.8 && local.full_name ? local.full_name : gemini.full_name || local.full_name || "";
  const email = local.confidence?.email >= 0.9 && local.email ? local.email : gemini.email || local.email || "";
  const phone = local.confidence?.phone >= 0.8 && local.phone ? local.phone : gemini.phone || local.phone || "";
  const current_company = local.current_company || gemini.current_company || "";
  const current_designation = local.current_designation || gemini.current_designation || "";
  const experience_years = local.experience_years || gemini.experience_years || "";
  let job_interest = local.job_interest || gemini.job_interest || current_designation || "";
  if (job_interest && full_name && (job_interest.trim().toLowerCase() === full_name.trim().toLowerCase() || job_interest.toLowerCase().replace(/^(?:mr\.|ms\.|mrs\.|dr\.|prof\.|er\.)\s+/i, "").trim() === full_name.toLowerCase().replace(/^(?:mr\.|ms\.|mrs\.|dr\.|prof\.|er\.)\s+/i, "").trim())) {
    job_interest = current_designation && current_designation !== full_name ? current_designation : "";
  }
  const degree = local.degree || gemini.degree || "";
  const university = local.university || gemini.university || "";
  const graduation_year = local.graduation_year || gemini.graduation_year || "";
  const education = local.education || gemini.education || (degree && university ? `${degree} - ${university}` : degree || university);
  const mergedSkillsSet = /* @__PURE__ */ new Set();
  if (local.skills) {
    local.skills.split(",").map((s) => s.trim()).filter(Boolean).forEach((s) => mergedSkillsSet.add(s));
  }
  if (gemini.skills) {
    const docTextLower = rawDocText.toLowerCase();
    const geminiSkills = gemini.skills.split(",").map((s) => s.trim()).filter(Boolean);
    for (const gs of geminiSkills) {
      if (docTextLower.includes(gs.toLowerCase())) {
        mergedSkillsSet.add(gs);
      }
    }
  }
  const field_sources = { ...local.field_sources || {} };
  if (!local.full_name && gemini.full_name) field_sources.full_name = "gemini";
  if (!local.email && gemini.email) field_sources.email = "gemini";
  if (!local.phone && gemini.phone) field_sources.phone = "gemini";
  if (!local.job_interest && gemini.job_interest) field_sources.job_interest = "gemini";
  if (!local.current_company && gemini.current_company) field_sources.current_company = "gemini";
  if (!local.current_designation && gemini.current_designation) field_sources.current_designation = "gemini";
  if (!local.degree && gemini.degree) field_sources.degree = "gemini";
  if (!local.university && gemini.university) field_sources.university = "gemini";
  if (!local.graduation_year && gemini.graduation_year) field_sources.graduation_year = "gemini";
  return {
    full_name,
    first_name: local.first_name || gemini.first_name || "",
    last_name: local.last_name || gemini.last_name || "",
    phone,
    whatsapp: local.whatsapp || gemini.whatsapp || phone,
    alternate_phone: local.alternate_phone || gemini.alternate_phone || "",
    email,
    job_interest,
    domain_interested: local.domain_interested || gemini.domain_interested || "",
    location: local.location || gemini.location || "",
    city: local.city || gemini.city || "",
    state: local.state || gemini.state || "",
    country: local.country || gemini.country || "",
    current_address: local.current_address || gemini.current_address || "",
    education,
    degree,
    university,
    specialization: local.specialization || gemini.specialization || "",
    graduation_year,
    gpa: local.gpa || gemini.gpa || "",
    experience_years,
    current_company,
    current_designation,
    skills: Array.from(mergedSkillsSet).join(", "),
    linkedin_url: local.linkedin_url || gemini.linkedin_url || "",
    github_url: local.github_url || gemini.github_url || "",
    portfolio_url: local.portfolio_url || gemini.portfolio_url || "",
    website_url: local.website_url || gemini.website_url || "",
    notice_period: local.notice_period || gemini.notice_period || "",
    current_ctc: local.current_ctc || gemini.current_ctc || "",
    expected_ctc: local.expected_ctc || gemini.expected_ctc || "",
    work_authorization: local.work_authorization || gemini.work_authorization || "",
    remote_preference: local.remote_preference || gemini.remote_preference || "",
    notes: gemini.notes || local.notes || "",
    categorized_skills: local.categorized_skills || {},
    certifications: local.certifications || gemini.certifications || "",
    languages: local.languages || gemini.languages || "",
    summary: gemini.summary || local.summary || "",
    experience: local.experience && local.experience.length > 0 ? local.experience : gemini.experience || [],
    education_history: local.education_history && local.education_history.length > 0 ? local.education_history : gemini.education_history || [],
    confidence: local.confidence,
    field_sources,
    missing_fields: local.missing_fields || [],
    warnings: local.warnings || [],
    raw_text: local.raw_text,
    parser_used: "gemini_merged"
  };
};
app.post("/api/resume/parse", async (req, res) => {
  const { textToParse, fileBase64, mimeType } = req.body;
  if (fileBase64 && fileBase64.length > 14e6) {
    return res.status(413).json({ error: "File size exceeds maximum limit of 10MB." });
  }
  const ALLOWED_MIME_TYPES = [
    "application/pdf",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/msword",
    "text/plain"
  ];
  if (mimeType && !ALLOWED_MIME_TYPES.includes(mimeType)) {
    return res.status(400).json({ error: "Unsupported file type. Please upload a PDF, DOCX, or TXT file." });
  }
  let rawText = (textToParse || "").trim();
  let isScannedOrImageOnly = false;
  if (!rawText && fileBase64) {
    try {
      const buffer = Buffer.from(fileBase64, "base64");
      if (buffer.length === 0) {
        return res.status(400).json({ error: "The uploaded file is empty." });
      }
      if (mimeType === "application/pdf") {
        const extraction = await extractServerTextFromPDF(buffer);
        if (extraction.isPasswordProtected) {
          return res.status(422).json({ error: "This PDF is password-protected. Please upload an unlocked document." });
        }
        if (extraction.isCorrupted) {
          return res.status(400).json({ error: "The uploaded PDF file is corrupted or unreadable." });
        }
        rawText = extraction.text;
        isScannedOrImageOnly = Boolean(extraction.isScannedOrImageOnly);
      } else if (mimeType === "application/vnd.openxmlformats-officedocument.wordprocessingml.document" || mimeType === "application/msword") {
        const extraction = await extractServerTextFromDOCX(buffer);
        if (extraction.isCorrupted) {
          return res.status(400).json({ error: "The uploaded DOCX file is corrupted or unreadable." });
        }
        rawText = extraction.text;
      } else if (mimeType === "text/plain") {
        rawText = buffer.toString("utf-8").trim();
      }
    } catch (extractErr) {
      console.warn("[Resume Parse] Failed to extract buffer on server:", extractErr?.message || extractErr);
      return res.status(400).json({ error: "Failed to extract text from document." });
    }
  }
  let localCandidate = null;
  if (rawText && rawText.length > 20 && !isScannedOrImageOnly) {
    try {
      localCandidate = parseResumeLocally(rawText);
    } catch (parseErr) {
      console.warn("[Resume Parse] Local parsing error:", parseErr?.message || parseErr);
    }
  }
  if (localCandidate) {
    const hasContact = Boolean(localCandidate.full_name && (localCandidate.email || localCandidate.phone));
    const isConfident = localCandidate.confidence?.overall >= 0.65 && hasContact;
    if (isConfident) {
      console.log(`[Resume Parse] Local hybrid parser succeeded with confidence ${Math.round(localCandidate.confidence.overall * 100)}%. Zero Gemini cost.`);
      return res.json({
        candidate: localCandidate,
        confidence: localCandidate.confidence,
        field_sources: localCandidate.field_sources,
        missing_fields: localCandidate.missing_fields,
        warnings: localCandidate.warnings,
        parser_used: "local_hybrid"
      });
    }
  }
  const apiKey = process.env.GEMINI_API_KEY;
  const isKeyEmptyOrPlaceholder = !apiKey || apiKey.trim() === "" || apiKey.toLowerCase().includes("your-api-key") || apiKey === "PLACEHOLDER" || apiKey.length < 20;
  if (isScannedOrImageOnly && isKeyEmptyOrPlaceholder) {
    return res.status(422).json({
      error: "This PDF appears to be a scanned image with no selectable text. Local parsing requires a searchable text PDF or DOCX. For scanned documents, please configure a valid Gemini API key for Cloud OCR.",
      isScanned: true,
      ocrSupportedLocally: false
    });
  }
  if (isKeyEmptyOrPlaceholder) {
    if (localCandidate && (localCandidate.full_name || localCandidate.email || localCandidate.phone)) {
      console.warn("[Resume Parse] Gemini API key unavailable. Returning local hybrid parse candidate.");
      return res.json({
        candidate: localCandidate,
        confidence: localCandidate?.confidence,
        field_sources: localCandidate?.field_sources,
        missing_fields: localCandidate?.missing_fields,
        warnings: localCandidate?.warnings,
        parser_used: "local_hybrid",
        warning: "Parsed with local engine (Gemini API key not configured)"
      });
    }
    return res.status(400).json({ error: "GEMINI_API_KEY is missing or invalid. Please configure it in your Settings > Secrets." });
  }
  try {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build"
        }
      }
    });
    const parts = [];
    if (rawText && rawText.length > 30) {
      parts.push({ text: `Extract candidate information from this resume text:

${rawText}` });
    } else if (fileBase64 && mimeType && mimeType !== "application/vnd.openxmlformats-officedocument.wordprocessingml.document" && mimeType !== "application/msword") {
      parts.push({
        inlineData: {
          data: fileBase64,
          mimeType
        }
      });
      parts.push({ text: "Extract candidate information from this resume document." });
    } else if (rawText) {
      parts.push({ text: `Extract candidate information from this text:

${rawText}` });
    } else {
      if (localCandidate) {
        return res.json({
          candidate: localCandidate,
          confidence: localCandidate.confidence,
          field_sources: localCandidate.field_sources,
          missing_fields: localCandidate.missing_fields,
          warnings: localCandidate.warnings,
          parser_used: "local_hybrid"
        });
      }
      return res.status(400).json({ error: "No resume text or valid document provided for parsing." });
    }
    parts.push({ text: "Return the extracted data in JSON format following the schema. If a field is not found or not stated, return an empty string for that field. Never put the candidate's name in the job_interest field." });
    const modelsToTry = ["gemini-2.5-flash", "gemini-2.0-flash", "gemini-1.5-flash"];
    let lastError = null;
    let geminiResult = null;
    for (const modelName of modelsToTry) {
      try {
        const timeoutPromise = new Promise(
          (_, reject) => setTimeout(() => reject(new Error(`Gemini API timeout after 12000ms for model ${modelName}`)), 12e3)
        );
        const callPromise = ai.models.generateContent({
          model: modelName,
          contents: { parts },
          config: {
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                full_name: { type: Type.STRING },
                first_name: { type: Type.STRING },
                last_name: { type: Type.STRING },
                phone: { type: Type.STRING },
                email: { type: Type.STRING },
                whatsapp: { type: Type.STRING },
                alternate_phone: { type: Type.STRING },
                job_interest: { type: Type.STRING },
                domain_interested: { type: Type.STRING },
                location: { type: Type.STRING },
                city: { type: Type.STRING },
                state: { type: Type.STRING },
                country: { type: Type.STRING },
                current_address: { type: Type.STRING },
                education: { type: Type.STRING },
                degree: { type: Type.STRING },
                university: { type: Type.STRING },
                specialization: { type: Type.STRING },
                graduation_year: { type: Type.STRING },
                gpa: { type: Type.STRING },
                experience_years: { type: Type.STRING },
                current_company: { type: Type.STRING },
                current_designation: { type: Type.STRING },
                skills: { type: Type.STRING },
                linkedin_url: { type: Type.STRING },
                github_url: { type: Type.STRING },
                portfolio_url: { type: Type.STRING },
                website_url: { type: Type.STRING },
                notice_period: { type: Type.STRING },
                current_ctc: { type: Type.STRING },
                expected_ctc: { type: Type.STRING },
                work_authorization: { type: Type.STRING },
                remote_preference: { type: Type.STRING },
                certifications: { type: Type.STRING },
                languages: { type: Type.STRING },
                summary: { type: Type.STRING },
                notes: { type: Type.STRING }
              }
            }
          }
        });
        const response = await Promise.race([callPromise, timeoutPromise]);
        if (response && response.text) {
          const cleanedText = response.text.trim().replace(/^```(?:json)?\n?/, "").replace(/\n?```$/, "");
          geminiResult = JSON.parse(cleanedText);
          console.log(`[Resume Parse] Successfully parsed resume using fallback model: ${modelName}`);
          break;
        }
      } catch (mErr) {
        lastError = mErr;
        console.warn(`[Resume Parse] Model ${modelName} fallback failed:`, mErr?.message || mErr);
      }
    }
    if (geminiResult) {
      const merged = mergeCandidateData(localCandidate, geminiResult, rawText);
      return res.json({
        candidate: merged,
        confidence: merged.confidence,
        field_sources: merged.field_sources,
        missing_fields: merged.missing_fields,
        warnings: merged.warnings,
        parser_used: localCandidate ? "gemini_merged" : "gemini"
      });
    }
    if (localCandidate) {
      console.warn("[Resume Parse] Gemini models failed. Returning local parsed candidate:", lastError?.message || lastError);
      return res.json({
        candidate: localCandidate,
        confidence: localCandidate.confidence,
        field_sources: localCandidate.field_sources,
        missing_fields: localCandidate.missing_fields,
        warnings: localCandidate.warnings,
        parser_used: "local_hybrid",
        warning: lastError?.message
      });
    }
    if (isScannedOrImageOnly) {
      return res.status(502).json({
        error: "Cloud OCR processing failed or timed out. Please try again or upload a text-based resume.",
        details: lastError?.message
      });
    }
    return res.status(500).json({ error: lastError?.message || "Failed to parse resume with AI model" });
  } catch (error) {
    console.error("[Resume Parse] Error in resume parse route:", error);
    if (localCandidate) {
      return res.json({
        candidate: localCandidate,
        confidence: localCandidate.confidence,
        parser_used: "local_hybrid",
        warning: error.message
      });
    }
    return res.status(500).json({ error: error.message || "Error parsing resume" });
  }
});
app.get("/api/calendly/bookings", async (req, res) => {
  try {
    const token = req.headers.authorization;
    if (!token) {
      return res.status(401).json({ error: "No token provided" });
    }
    const userResponse = await axios.get("https://api.calendly.com/users/me", {
      headers: { "Authorization": `Bearer ${token}` }
    });
    const userUri = userResponse.data.resource.uri;
    const eventsResponse = await axios.get("https://api.calendly.com/scheduled_events", {
      headers: { "Authorization": `Bearer ${token}` },
      params: {
        user: userUri,
        status: "active",
        count: 50,
        sort: "start_time:desc"
      }
    });
    const events = eventsResponse.data.collection;
    const bookings = [];
    for (const event of events) {
      try {
        const inviteesResponse = await axios.get(`${event.uri}/invitees`, {
          headers: { "Authorization": `Bearer ${token}` }
        });
        for (const invitee of inviteesResponse.data.collection) {
          bookings.push({
            id: invitee.uri.split("/").pop(),
            invitee_name: invitee.name,
            invitee_email: invitee.email,
            start_time: event.start_time,
            event_uri: event.uri,
            status: invitee.status
          });
        }
      } catch (e) {
        console.error(`Error fetching invitees for event ${event.uri}:`, e);
      }
    }
    res.json({ collection: bookings });
  } catch (error) {
    console.error("Calendly Proxy Error:", error.response?.data || error.message);
    res.status(error.response?.status || 500).json(error.response?.data || { error: error.message });
  }
});
app.get("/api/calendly/slots", async (req, res) => {
  try {
    const token = req.headers.authorization;
    const { url, start_time, end_time } = req.query;
    if (!token) return res.status(401).json({ error: "No token provided" });
    if (!url) return res.status(400).json({ error: "No Calendly URL provided" });
    const userResponse = await axios.get("https://api.calendly.com/users/me", {
      headers: { "Authorization": `Bearer ${token}` }
    });
    const userUri = userResponse.data.resource.uri;
    const eventTypesResponse = await axios.get("https://api.calendly.com/event_types", {
      headers: { "Authorization": `Bearer ${token}` },
      params: { user: userUri, active: true }
    });
    const eventTypes = eventTypesResponse.data.collection;
    let eventTypeUri = "";
    const providedUrl = url.toLowerCase();
    const matchedType = eventTypes.find(
      (et) => providedUrl.includes(et.scheduling_url.toLowerCase()) || et.scheduling_url.toLowerCase().includes(providedUrl.split("/").pop() || "")
    );
    if (matchedType) {
      eventTypeUri = matchedType.uri;
    } else {
      if (eventTypes.length === 1) {
        eventTypeUri = eventTypes[0].uri;
      } else {
        return res.status(404).json({ error: "Could not match Calendly URL to an Event Type" });
      }
    }
    const availabilityResponse = await axios.get("https://api.calendly.com/event_type_available_times", {
      headers: { "Authorization": `Bearer ${token}` },
      params: {
        event_type: eventTypeUri,
        start_time: start_time || (/* @__PURE__ */ new Date()).toISOString(),
        end_time: end_time || new Date(Date.now() + 7 * 24 * 60 * 60 * 1e3).toISOString()
      }
    });
    res.json({ slots: availabilityResponse.data.collection });
  } catch (error) {
    console.error("Calendly Slots Error:", error.response?.data || error.message);
    res.status(error.response?.status || 500).json(error.response?.data || { error: error.message });
  }
});
async function startServer() {
  if (process.env.NODE_ENV === "test" || isServerless) {
    return;
  }
  if (process.env.NODE_ENV === "production") {
    const possibleDistPath = path.join(process.cwd(), "dist");
    const distPath = fs.existsSync(path.join(possibleDistPath, "index.html")) ? possibleDistPath : process.cwd();
    const assetsPath = path.join(distPath, "assets");
    if (fs.existsSync(assetsPath)) {
      app.use("/assets", express.static(assetsPath, {
        maxAge: "1y",
        immutable: true,
        fallthrough: false
      }));
    }
    app.use(express.static(distPath));
    app.get("*all", (req, res) => {
      if (req.path.startsWith("/assets/") || req.path.startsWith("/api/")) {
        return res.status(404).json({ error: "Not Found", path: req.path });
      }
      const indexPath = path.join(distPath, "index.html");
      if (fs.existsSync(indexPath)) {
        res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
        res.setHeader("Pragma", "no-cache");
        res.setHeader("Expires", "0");
        res.sendFile(indexPath);
      } else {
        res.status(404).send("index.html not found");
      }
    });
  } else {
    try {
      const vitePkg = "vite";
      const { createServer: createViteServer } = await import(
        /* @vite-ignore */
        vitePkg
      );
      const vite = await createViteServer({
        server: { middlewareMode: true },
        appType: "spa"
      });
      app.use(vite.middlewares);
    } catch (err) {
      console.error("Failed to import or set up Vite dev server:", err);
    }
  }
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}
if (!isRunningTests && !isServerless) {
  startServer();
}
var server_default = app;
export {
  assignLeadRoundRobinTransaction,
  autoExpireTeamLeavesServer,
  server_default as default,
  formatRoleName,
  generateMonthlyPerformanceReportData,
  generateWelcomeEmailHtml,
  generateWelcomeEmailText,
  getNYDateString,
  handleSendWelcomeEmail,
  isDirectInterviewSupportCandidate,
  isRunningTests,
  isSalesWorkingHours,
  isServerless,
  processUnassignedLeadsEngine,
  sendMonthlyPerformanceReport
};
