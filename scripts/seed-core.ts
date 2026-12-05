/**
 * Pure seed plan — no database, no DOM, no I/O.
 *
 * `seedDocuments` is an async generator: documents are produced one at a time
 * and consumed one at a time by `applySeed`, so seeding a large corpus never
 * holds the whole dataset in memory. Natural keys (email / title / slug) plus
 * `$setOnInsert` make a second run a no-op — this is the write-side "cache":
 * already-seeded documents are never fetched into memory or rewritten.
 */

import { hash } from "@node-rs/argon2";

export type SeedCollection = "users" | "examples" | "challenges";

export interface SeedDocument {
  collection: SeedCollection;
  filter: Record<string, unknown>;
  document: Record<string, unknown>;
  label: string;
}

export interface SeedConfig {
  adminEmail: string;
  adminPassword: string;
  adminName: string;
}

export interface SeedStats {
  inserted: number;
  unchanged: number;
}

export type Upsert = (
  collection: SeedCollection,
  filter: Record<string, unknown>,
  document: Record<string, unknown>,
) => Promise<boolean>;

type Example = readonly [
  title: string,
  description: string,
  category: string,
  difficulty: string,
  code: string,
];

// Deterministic, bounded content. Phase 4 task 4.17 / Phase 5 task 5.12
// replace placeholders with the reviewed 30-program corpus.
const EXAMPLES: readonly Example[] = [
  [
    "Hello Console",
    "Print your first message.",
    "basics",
    "beginner",
    'console.log("Hello, JS Flow!");',
  ],
  [
    "Declaring Variables",
    "let, const and reassignment.",
    "variables",
    "beginner",
    'let count = 0;\nconst label = "items";\ncount = count + 1;\nconsole.log(count, label);',
  ],
  [
    "Arithmetic Operators",
    "Add, subtract, multiply and divide.",
    "math",
    "beginner",
    "const a = 7, b = 3;\nconsole.log(a + b, a - b, a * b, a / b, a % b);",
  ],
  [
    "Comparison Operators",
    "Compare values and see booleans.",
    "math",
    "beginner",
    'console.log(5 > 3, 5 === 5, 5 !== "5");',
  ],
  [
    "If and Else",
    "Branch on a condition.",
    "conditionals",
    "beginner",
    'const score = 72;\nif (score >= 50) {\n  console.log("pass");\n} else {\n  console.log("retry");\n}',
  ],
  [
    "For Loop",
    "Count with a classic for loop.",
    "loops",
    "beginner",
    "for (let i = 0; i < 3; i = i + 1) {\n  console.log(i);\n}",
  ],
  [
    "While Loop",
    "Repeat until a condition changes.",
    "loops",
    "beginner",
    "let n = 0;\nwhile (n < 3) {\n  console.log(n);\n  n = n + 1;\n}",
  ],
  [
    "Do While",
    "Run the body at least once.",
    "loops",
    "intermediate",
    "let n = 5;\ndo {\n  console.log(n);\n  n = n - 1;\n} while (n > 0);",
  ],
  [
    "Nested Loops",
    "A loop inside a loop.",
    "loops",
    "intermediate",
    "for (let row = 1; row <= 2; row = row + 1) {\n  for (let col = 1; col <= 2; col = col + 1) {\n    console.log(row, col);\n  }\n}",
  ],
  [
    "Break and Continue",
    "Leave a loop or skip an iteration.",
    "loops",
    "intermediate",
    "for (let i = 0; i < 5; i = i + 1) {\n  if (i === 1) continue;\n  if (i === 4) break;\n  console.log(i);\n}",
  ],
  [
    "Function Declaration",
    "Define and call a named function.",
    "functions",
    "beginner",
    "function double(x) {\n  return x * 2;\n}\nconsole.log(double(4));",
  ],
  [
    "Arrow Functions",
    "A compact function syntax.",
    "functions",
    "intermediate",
    "const square = (x) => x * x;\nconsole.log(square(5));",
  ],
  [
    "Recursive Factorial",
    "A function that calls itself.",
    "functions",
    "advanced",
    "function factorial(n) {\n  if (n <= 1) return 1;\n  return n * factorial(n - 1);\n}\nconsole.log(factorial(5));",
  ],
  [
    "Closure Counter",
    "A function remembering its scope.",
    "functions",
    "advanced",
    "function makeCounter() {\n  let count = 0;\n  return function () {\n    count = count + 1;\n    return count;\n  };\n}\nconst next = makeCounter();\nconsole.log(next(), next());",
  ],
  [
    "Array Basics",
    "Index, length and push.",
    "arrays",
    "beginner",
    'const items = ["a", "b"];\nitems.push("c");\nconsole.log(items.length, items[0]);',
  ],
  [
    "Array Map",
    "Transform every element.",
    "arrays",
    "intermediate",
    "const nums = [1, 2, 3];\nconsole.log(nums.map((n) => n * 2));",
  ],
  [
    "Array Reduce",
    "Fold an array into one value.",
    "arrays",
    "intermediate",
    "const nums = [1, 2, 3];\nconsole.log(nums.reduce((sum, n) => sum + n, 0));",
  ],
  [
    "Object Literal",
    "Properties and nested values.",
    "objects",
    "beginner",
    'const user = { name: "Ada", age: 36 };\nconsole.log(user.name, user["age"]);',
  ],
  [
    "Destructuring",
    "Unpack arrays and objects.",
    "objects",
    "intermediate",
    "const point = { x: 1, y: 2 };\nconst { x, y } = point;\nconsole.log(x, y);",
  ],
  [
    "Try and Catch",
    "Handle an error without crashing.",
    "errors",
    "intermediate",
    'try {\n  throw new Error("oops");\n} catch (error) {\n  console.log(error.message);\n} finally {\n  console.log("done");\n}',
  ],
  [
    "Template Literals",
    "Interpolate expressions in strings.",
    "strings",
    "beginner",
    'const name = "Ada";\nconsole.log(`Hello, ${name}!`);',
  ],
  [
    "Switch Statement",
    "Choose one of several branches.",
    "conditionals",
    "intermediate",
    'const day = 2;\nswitch (day) {\n  case 1: console.log("Mon"); break;\n  case 2: console.log("Tue"); break;\n  default: console.log("Other");\n}',
  ],
];

/**
 * Expected console output per example, generated by running each program
 * through the engine and formatting values with the web app's display rules
 * (`apps/web/src/components/value-display.ts`). Regenerate after changing
 * example code: `tsx scripts/gen-outputs.ts` (scratch helper, not committed).
 */
const EXPECTED_OUTPUTS: Readonly<Record<string, readonly string[]>> = {
  "Hello Console": ['"Hello, JS Flow!"'],
  "Declaring Variables": ["1", '"items"'],
  "Arithmetic Operators": ["10", "4", "21", "2.3333333333333335", "1"],
  "Comparison Operators": ["true", "true", "true"],
  "If and Else": ['"pass"'],
  "For Loop": ["0", "1", "2"],
  "While Loop": ["0", "1", "2"],
  "Do While": ["5", "4", "3", "2", "1"],
  "Nested Loops": ["1", "1", "1", "2", "2", "1", "2", "2"],
  "Break and Continue": ["0", "2", "3"],
  "Function Declaration": ["8"],
  "Arrow Functions": ["25"],
  "Recursive Factorial": ["120"],
  "Closure Counter": ["1", "2"],
  "Array Basics": ["3", '"a"'],
  "Array Map": ["[2,4,6]"],
  "Array Reduce": ["6"],
  "Object Literal": ['"Ada"', "36"],
  Destructuring: ["1", "2"],
  "Try and Catch": ['"oops"', '"done"'],
  "Template Literals": ['"Hello, Ada!"'],
  "Switch Statement": ['"Tue"'],
};

interface SeedChallengeTest {
  type: "output-equals" | "output-contains" | "global-equals";
  expected: unknown;
  name?: string;
}

type Challenge = readonly [
  slug: string,
  title: string,
  prompt: string,
  starterCode: string,
  category: string,
  difficulty: string,
  xp: number,
  solutionCode: string,
  tests: readonly SeedChallengeTest[],
  hints: readonly string[],
];

const CHALLENGES: readonly Challenge[] = [
  [
    "sum-two-numbers",
    "Sum Two Numbers",
    "Return the sum of a and b.",
    "function sum(a, b) {\n  return a - b;\n}\nconsole.log(sum(2, 3));\nconsole.log(sum(-1, 1));",
    "math",
    "beginner",
    10,
    "function sum(a, b) {\n  return a + b;\n}\nconsole.log(sum(2, 3));\nconsole.log(sum(-1, 1));",
    [{ type: "output-equals", expected: [5, 0] }],
    ["The + operator adds numbers.", "sum(-1, 1) should cancel out to 0."],
  ],
  [
    "fizz-buzz",
    "Fizz Buzz",
    "Print Fizz for multiples of 3, Buzz for 5, both for 15.",
    "for (let i = 1; i <= 15; i = i + 1) {\n  console.log(i);\n}",
    "conditionals",
    "beginner",
    20,
    'for (let i = 1; i <= 15; i = i + 1) {\n  if (i % 15 === 0) console.log("FizzBuzz");\n  else if (i % 3 === 0) console.log("Fizz");\n  else if (i % 5 === 0) console.log("Buzz");\n  else console.log(i);\n}',
    [
      {
        type: "output-equals",
        expected: [
          1,
          2,
          "Fizz",
          4,
          "Buzz",
          "Fizz",
          7,
          8,
          "Fizz",
          "Buzz",
          11,
          "Fizz",
          13,
          14,
          "FizzBuzz",
        ],
      },
    ],
    ["Check divisibility by 15 before 3 and 5.", "Use % to test remainders."],
  ],
  [
    "recursive-factorial",
    "Factorial",
    "Compute factorial(5) with recursion.",
    "function factorial(n) {\n  return n;\n}\nconsole.log(factorial(5));",
    "functions",
    "intermediate",
    25,
    "function factorial(n) {\n  if (n <= 1) return 1;\n  return n * factorial(n - 1);\n}\nconsole.log(factorial(5));",
    [{ type: "output-equals", expected: [120] }],
    [
      "The base case is n <= 1 returning 1.",
      "factorial(5) is 5 * factorial(4).",
    ],
  ],
  [
    "reverse-string",
    "Reverse a String",
    "Reverse the given string without built-in reverse.",
    'function reverse(text) {\n  return text;\n}\nconsole.log(reverse("hello"));\nconsole.log(reverse("abc"));',
    "strings",
    "beginner",
    15,
    'function reverse(text) {\n  let out = "";\n  for (let i = text.length - 1; i >= 0; i = i - 1) {\n    out = out + text[i];\n  }\n  return out;\n}\nconsole.log(reverse("hello"));\nconsole.log(reverse("abc"));',
    [{ type: "output-equals", expected: ["olleh", "cba"] }],
    [
      "Walk the string backwards from the end.",
      "text[i] gives the character at index i.",
    ],
  ],
  [
    "max-in-array",
    "Largest Value",
    "Find the largest number in an array.",
    "function maxOf(nums) {\n  return nums[0];\n}\nconsole.log(maxOf([3, 9, 4]));\nconsole.log(maxOf([-5, -1]));",
    "arrays",
    "beginner",
    15,
    "function maxOf(nums) {\n  let best = nums[0];\n  for (const n of nums) {\n    if (n > best) best = n;\n  }\n  return best;\n}\nconsole.log(maxOf([3, 9, 4]));\nconsole.log(maxOf([-5, -1]));",
    [{ type: "output-equals", expected: [9, -1] }],
    [
      "Start with the first element as the maximum.",
      "Replace best whenever you see a bigger number.",
    ],
  ],
  [
    "count-vowels",
    "Count Vowels",
    "Count vowels in a lowercase string.",
    'function countVowels(text) {\n  return 0;\n}\nconsole.log(countVowels("hello"));\nconsole.log(countVowels("sky"));',
    "strings",
    "intermediate",
    20,
    'function countVowels(text) {\n  let count = 0;\n  const vowels = "aeiou";\n  for (let i = 0; i < text.length; i = i + 1) {\n    if (vowels.indexOf(text[i]) >= 0) count = count + 1;\n  }\n  return count;\n}\nconsole.log(countVowels("hello"));\nconsole.log(countVowels("sky"));',
    [{ type: "output-equals", expected: [2, 0] }],
    [
      "Lowercase input is guaranteed.",
      "Check each character against a, e, i, o, u.",
    ],
  ],
  [
    "fibonacci-sequence",
    "Fibonacci",
    "Print the first 8 Fibonacci numbers.",
    "let a = 0, b = 1;\nconsole.log(a);",
    "loops",
    "intermediate",
    25,
    "let a = 0, b = 1;\nfor (let i = 0; i < 8; i = i + 1) {\n  console.log(a);\n  const next = a + b;\n  a = b;\n  b = next;\n}",
    [{ type: "output-equals", expected: [0, 1, 1, 2, 3, 5, 8, 13] }],
    [
      "Keep the previous two numbers in variables.",
      "Swap with a temporary variable each step.",
    ],
  ],
  [
    "is-palindrome",
    "Palindrome",
    "Return true when a string reads the same backwards.",
    'function isPalindrome(text) {\n  return false;\n}\nconsole.log(isPalindrome("racecar"));\nconsole.log(isPalindrome("hello"));',
    "strings",
    "intermediate",
    20,
    'function isPalindrome(text) {\n  let reversed = "";\n  for (let i = text.length - 1; i >= 0; i = i - 1) {\n    reversed = reversed + text[i];\n  }\n  return text === reversed;\n}\nconsole.log(isPalindrome("racecar"));\nconsole.log(isPalindrome("hello"));',
    [{ type: "output-equals", expected: [true, false] }],
    [
      "A palindrome reads the same backwards.",
      "Compare the text with its reverse.",
    ],
  ],
  [
    "group-by-category",
    "Group By",
    "Group objects by their category field.",
    'function groupBy(items) {\n  return {};\n}\nconst items = [{ category: "a", v: 1 }, { category: "a", v: 2 }, { category: "b", v: 3 }];\nconsole.log(JSON.stringify(groupBy(items)));',
    "objects",
    "advanced",
    35,
    'function groupBy(items) {\n  let groups = {};\n  for (const item of items) {\n    const key = item.category;\n    const existing = groups[key] || [];\n    groups = Object.assign(groups, { [key]: [...existing, item] });\n  }\n  return groups;\n}\nconst items = [{ category: "a", v: 1 }, { category: "a", v: 2 }, { category: "b", v: 3 }];\nconsole.log(JSON.stringify(groupBy(items)));',
    [
      {
        type: "output-equals",
        expected: [
          '{"a":[{"category":"a","v":1},{"category":"a","v":2}],"b":[{"category":"b","v":3}]}',
        ],
      },
    ],
    [
      "Create an empty array the first time a category appears.",
      "Spread-push each item into its category array.",
    ],
  ],
  [
    "flatten-array",
    "Flatten",
    "Flatten a nested array one level deep.",
    "function flatten(items) {\n  return items;\n}\nconsole.log(JSON.stringify(flatten([[1, 2], [3], []])));\nconsole.log(JSON.stringify(flatten([1, [2, 3], 4])));",
    "arrays",
    "advanced",
    30,
    'function flatten(items) {\n  const out = [];\n  for (const item of items) {\n    if (typeof item === "object" && item !== null) {\n      for (const inner of item) out.push(inner);\n    } else {\n      out.push(item);\n    }\n  }\n  return out;\n}\nconsole.log(JSON.stringify(flatten([[1, 2], [3], []])));\nconsole.log(JSON.stringify(flatten([1, [2, 3], 4])));',
    [{ type: "output-equals", expected: ["[1,2,3]", "[1,2,3,4]"] }],
    [
      "Use nested loops for the inner arrays.",
      'Arrays are the items whose typeof is "object".',
    ],
  ],
];

/** Argon2id hashing (Phase 4 task 4.16 / 4.17). */
async function hashPassword(password: string): Promise<string> {
  return hash(password, {
    algorithm: 2,
    memoryCost: 19_456,
    timeCost: 2,
    parallelism: 1,
  });
}

export async function* seedDocuments(
  config: SeedConfig,
): AsyncGenerator<SeedDocument> {
  const email = config.adminEmail.trim().toLowerCase();
  if (email === "") throw new Error("SEED_ADMIN_EMAIL is required");
  if (config.adminPassword === "")
    throw new Error("SEED_ADMIN_PASSWORD is required");

  const now = new Date();
  const passwordHash = await hashPassword(config.adminPassword);

  yield {
    collection: "users",
    filter: { email },
    document: {
      name: config.adminName,
      email,
      passwordHash,
      role: "admin",
      status: "active",
      avatarUrl: "",
      bio: "",
      preferences: {
        theme: "dark",
        editorFontSize: 14,
        playbackSpeed: 1,
      },
      stats: {
        xp: 0,
        streak: 0,
        longestStreak: 0,
        completedChallenges: 0,
      },
      createdAt: now,
      updatedAt: now,
    },
    label: `admin:${email}`,
  };

  for (const [title, description, category, difficulty, code] of EXAMPLES) {
    yield {
      collection: "examples",
      filter: { title },
      document: {
        title,
        description,
        code,
        category,
        difficulty,
        tags: [category, difficulty],
        authorEmail: email,
        isPublished: true,
        expectedOutput: EXPECTED_OUTPUTS[title] ?? [],
        stats: { views: 0, runs: 0, likes: 0 },
        createdAt: now,
        updatedAt: now,
      },
      label: `example:${title}`,
    };
  }

  for (const [
    slug,
    title,
    prompt,
    starterCode,
    category,
    difficulty,
    xp,
    solutionCode,
    tests,
    hints,
  ] of CHALLENGES) {
    yield {
      collection: "challenges",
      filter: { slug },
      document: {
        slug,
        title,
        prompt,
        starterCode,
        solutionCode,
        tests,
        hints,
        category,
        difficulty,
        xp,
        authorEmail: email,
        isPublished: true,
        engineVersion: "2.0.0",
        createdAt: now,
        updatedAt: now,
      },
      label: `challenge:${slug}`,
    };
  }
}

export async function applySeed(
  documents: AsyncIterable<SeedDocument>,
  upsert: Upsert,
): Promise<SeedStats> {
  let inserted = 0;
  let unchanged = 0;

  for await (const item of documents) {
    if (await upsert(item.collection, item.filter, item.document)) {
      inserted += 1;
    } else {
      unchanged += 1;
    }
  }

  return { inserted, unchanged };
}
