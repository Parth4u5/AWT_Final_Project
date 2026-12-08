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
    "Write sum(a, b) so it returns the arithmetic sum of its two arguments.\n\nExamples:\nsum(2, 3) → 5\nsum(-1, 1) → 0 (negatives cancel)\nsum(0, 7) → 7\n\nThe console.log calls at the bottom of the starter code are the tests.",
    "function sum(a, b) {\n  // TODO: return the sum of a and b\n  return 0;\n}\nconsole.log(sum(2, 3));\nconsole.log(sum(-1, 1));",
    "math",
    "beginner",
    10,
    "function sum(a, b) {\n  return a + b;\n}\nconsole.log(sum(2, 3));\nconsole.log(sum(-1, 1));",
    [{ type: "output-equals", expected: [5, 0] }],
    [
      "Use the + operator between a and b.",
      "Check the second test by hand: -1 + 1 = 0.",
    ],
  ],
  [
    "fizz-buzz",
    "Fizz Buzz",
    'Print the numbers from 1 to 15, but replace:\n- multiples of 3 with "Fizz"\n- multiples of 5 with "Buzz"\n- multiples of both (15) with "FizzBuzz"\n\nExpected output:\n1, 2, Fizz, 4, Buzz, Fizz, 7, 8, Fizz, Buzz, 11, Fizz, 13, 14, FizzBuzz',
    "for (let i = 1; i <= 15; i = i + 1) {\n  // TODO: print Fizz / Buzz / FizzBuzz instead of i where needed\n  console.log(i);\n}",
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
    [
      "Check divisibility by 15 before 3 and 5, or 15 will print Fizz.",
      "The % operator gives the remainder: i % 3 === 0 means divisible by 3.",
    ],
  ],
  [
    "recursive-factorial",
    "Factorial (Recursion)",
    "Compute factorial(n) recursively: factorial(5) = 5 × 4 × 3 × 2 × 1 = 120.\n\nEvery recursive function needs a base case that stops the calls:\nfactorial(1) = 1 and factorial(0) = 1 give the recursion somewhere to land.\n\nOpen the Call tree view while it runs to watch the nested calls unwind.",
    "function factorial(n) {\n  // TODO: add the base case (n <= 1 → 1) and the recursive step (n * factorial(n - 1))\n  return n;\n}\nconsole.log(factorial(5));",
    "functions",
    "intermediate",
    25,
    "function factorial(n) {\n  if (n <= 1) return 1;\n  return n * factorial(n - 1);\n}\nconsole.log(factorial(5));",
    [{ type: "output-equals", expected: [120] }],
    [
      "The base case is n <= 1 returning 1.",
      "factorial(5) is 5 * factorial(4) — the problem shrinks by one each call.",
    ],
  ],
  [
    "reverse-string",
    "Reverse a String",
    'Return the given string reversed, character by character (no built-in reverse helpers).\n\nExamples:\nreverse("hello") → "olleh"\nreverse("abc") → "cba"\nreverse("") → ""',
    'function reverse(text) {\n  // TODO: build the reversed string one character at a time\n  return text;\n}\nconsole.log(reverse("hello"));\nconsole.log(reverse("abc"));',
    "strings",
    "beginner",
    15,
    'function reverse(text) {\n  let out = "";\n  for (let i = text.length - 1; i >= 0; i = i - 1) {\n    out = out + text[i];\n  }\n  return out;\n}\nconsole.log(reverse("hello"));\nconsole.log(reverse("abc"));',
    [{ type: "output-equals", expected: ["olleh", "cba"] }],
    [
      "Walk the string backwards from text.length - 1 down to 0.",
      "Append each character to your result with out = out + text[i].",
    ],
  ],
  [
    "max-in-array",
    "Largest Value",
    "Return the largest number in the array.\n\nExamples:\nmaxOf([3, 9, 4]) → 9\nmaxOf([-5, -1]) → -1 (all-negative arrays still have a maximum)\nmaxOf([7]) → 7\n\nThe array is never empty.",
    "function maxOf(nums) {\n  // TODO: scan every element — returning nums[0] fails when the max is later\n  return nums[0];\n}\nconsole.log(maxOf([3, 9, 4]));\nconsole.log(maxOf([-5, -1]));",
    "arrays",
    "beginner",
    15,
    "function maxOf(nums) {\n  let best = nums[0];\n  for (const n of nums) {\n    if (n > best) best = n;\n  }\n  return best;\n}\nconsole.log(maxOf([3, 9, 4]));\nconsole.log(maxOf([-5, -1]));",
    [{ type: "output-equals", expected: [9, -1] }],
    [
      "Start with the first element as the current best.",
      "Replace best only when you see a strictly larger number.",
    ],
  ],
  [
    "count-vowels",
    "Count Vowels",
    'Count the vowels (a, e, i, o, u) in a lowercase string.\n\nExamples:\ncountVowels("hello") → 2\ncountVowels("sky") → 0 (y is not a vowel here)\ncountVowels("education") → 5',
    'function countVowels(text) {\n  // TODO: count characters that are vowels\n  return 0;\n}\nconsole.log(countVowels("hello"));\nconsole.log(countVowels("sky"));',
    "strings",
    "intermediate",
    20,
    'function countVowels(text) {\n  let count = 0;\n  const vowels = "aeiou";\n  for (let i = 0; i < text.length; i = i + 1) {\n    if (vowels.indexOf(text[i]) >= 0) count = count + 1;\n  }\n  return count;\n}\nconsole.log(countVowels("hello"));\nconsole.log(countVowels("sky"));',
    [{ type: "output-equals", expected: [2, 0] }],
    [
      "Input is guaranteed lowercase, so no case handling is needed.",
      'Check each character with vowels.indexOf(text[i]) >= 0, where vowels = "aeiou".',
    ],
  ],
  [
    "fibonacci-sequence",
    "Fibonacci Sequence",
    "Print the first 8 Fibonacci numbers, one per line.\n\nEach number is the sum of the previous two:\n0, 1, 1, 2, 3, 5, 8, 13\n\nKeep only the last two values in variables — no array needed.",
    "let a = 0;\nlet b = 1;\nconsole.log(a);\nconsole.log(b);\n// TODO: loop 6 more times, printing the next number each round",
    "loops",
    "intermediate",
    25,
    "let a = 0, b = 1;\nfor (let i = 0; i < 8; i = i + 1) {\n  console.log(a);\n  const next = a + b;\n  a = b;\n  b = next;\n}",
    [{ type: "output-equals", expected: [0, 1, 1, 2, 3, 5, 8, 13] }],
    [
      "Each step: next = a + b, then shift (a becomes b, b becomes next).",
      "Save next in a temporary variable before overwriting a and b.",
    ],
  ],
  [
    "is-palindrome",
    "Palindrome Check",
    'Return true when a string reads the same forwards and backwards.\n\nExamples:\nisPalindrome("racecar") → true\nisPalindrome("hello") → false\nisPalindrome("abca") → false (matching ends are not enough — every character must match its mirror)',
    'function isPalindrome(text) {\n  // TODO: compare the whole string with its reverse — ends matching is not sufficient\n  return text[0] === text[text.length - 1];\n}\nconsole.log(isPalindrome("racecar"));\nconsole.log(isPalindrome("hello"));\nconsole.log(isPalindrome("abca"));',
    "strings",
    "intermediate",
    20,
    'function isPalindrome(text) {\n  let reversed = "";\n  for (let i = text.length - 1; i >= 0; i = i - 1) {\n    reversed = reversed + text[i];\n  }\n  return text === reversed;\n}\nconsole.log(isPalindrome("racecar"));\nconsole.log(isPalindrome("hello"));\nconsole.log(isPalindrome("abca"));',
    [{ type: "output-equals", expected: [true, false, false] }],
    [
      "Build the reversed string the same way as the Reverse a String challenge.",
      "The text is a palindrome exactly when it equals its reverse.",
    ],
  ],
  [
    "group-by-category",
    "Group By Category",
    'Group an array of objects by their category field, preserving order.\n\nInput:\n[{category: "a", v: 1}, {category: "a", v: 2}, {category: "b", v: 3}]\n\nExpected output (JSON):\n{"a":[{"category":"a","v":1},{"category":"a","v":2}],"b":[{"category":"b","v":3}]}',
    'function groupBy(items) {\n  const groups = {};\n  for (const item of items) {\n    const key = item.category;\n    // TODO: append every item to its group — the starter only keeps the first item per category\n    if (!groups[key]) groups[key] = [item];\n  }\n  return groups;\n}\nconst items = [{ category: "a", v: 1 }, { category: "a", v: 2 }, { category: "b", v: 3 }];\nconsole.log(JSON.stringify(groupBy(items)));',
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
      "Start each new category with an empty array, then append.",
      "groups[key] || [] gives you the existing group or a fresh one.",
    ],
  ],
  [
    "flatten-array",
    "Flatten One Level",
    "Flatten a nested array one level deep: elements that are arrays are spliced in, everything else passes through.\n\nExamples:\nflatten([[1, 2], [3], []]) → [1, 2, 3]\nflatten([1, [2, 3], 4]) → [1, 2, 3, 4]",
    "function flatten(items) {\n  // TODO: walk items; when an item is itself an array, push its elements instead\n  return items.slice();\n}\nconsole.log(JSON.stringify(flatten([[1, 2], [3], []])));\nconsole.log(JSON.stringify(flatten([1, [2, 3], 4])));",
    "arrays",
    "advanced",
    30,
    'function flatten(items) {\n  const out = [];\n  for (const item of items) {\n    if (typeof item === "object" && item !== null) {\n      for (const inner of item) out.push(inner);\n    } else {\n      out.push(item);\n    }\n  }\n  return out;\n}\nconsole.log(JSON.stringify(flatten([[1, 2], [3], []])));\nconsole.log(JSON.stringify(flatten([1, [2, 3], 4])));',
    [{ type: "output-equals", expected: ["[1,2,3]", "[1,2,3,4]"] }],
    [
      "Use a nested loop for the inner arrays.",
      'Detect arrays with typeof item === "object" && item !== null.',
    ],
  ],
  [
    "bst-insert-search",
    "Binary Search Tree",
    "Build a binary search tree (BST) by inserting 10, 5, 15, 3, 7, then search it.\n\nBST rule: at each node, smaller values go to the left subtree, larger values go to the right. A null slot becomes a new node {value, left: null, right: null}.\n\nExpected: root.value prints 10, search(root, 7) prints true, search(root, 99) prints false.\n\nOpen the Data view to watch the tree itself grow node by node.",
    "function makeNode(v) {\n  return { value: v, left: null, right: null };\n}\nfunction insert(root, v) {\n  if (root === null) return makeNode(v);\n  if (v < root.value) root.left = insert(root.left, v);\n  // TODO: handle v >= root.value by inserting into root.right\n  return root;\n}\nfunction search(root, target) {\n  // TODO: walk the tree comparing target with root.value\n  return false;\n}\nlet root = null;\nroot = insert(root, 10);\nroot = insert(root, 5);\nroot = insert(root, 15);\nroot = insert(root, 3);\nroot = insert(root, 7);\nconsole.log(root.value);\nconsole.log(search(root, 7));\nconsole.log(search(root, 99));",
    "trees",
    "advanced",
    40,
    "function makeNode(v) {\n  return { value: v, left: null, right: null };\n}\nfunction insert(root, v) {\n  if (root === null) return makeNode(v);\n  if (v < root.value) root.left = insert(root.left, v);\n  else root.right = insert(root.right, v);\n  return root;\n}\nfunction search(root, target) {\n  if (root === null) return false;\n  if (target === root.value) return true;\n  if (target < root.value) return search(root.left, target);\n  return search(root.right, target);\n}\nlet root = null;\nroot = insert(root, 10);\nroot = insert(root, 5);\nroot = insert(root, 15);\nroot = insert(root, 3);\nroot = insert(root, 7);\nconsole.log(root.value);\nconsole.log(search(root, 7));\nconsole.log(search(root, 99));",
    [{ type: "output-equals", expected: [10, true, false] }],
    [
      "Insert recurses: smaller goes left, larger (or equal) goes right.",
      "Search follows the same left/right decision until it finds the value or hits null.",
      "After each insert the returned subtree must be assigned back (root.left = insert(...)).",
    ],
  ],
  [
    "linked-list-traversal",
    "Linked List Traversal",
    "A linked list is a chain of nodes {value, next}, ending when next is null.\n\nThe starter builds 1 → 2 → 3. Traverse it with a cursor (cur = head; while cur is not null: visit cur, then cur = cur.next), collect the values, and print:\n1. the sum of all values → 6\n2. the collected values as an array → [1, 2, 3]\n\nOpen the Data view to see the chain itself.",
    "function node(v) {\n  return { value: v, next: null };\n}\nlet head = node(1);\nhead.next = node(2);\nhead.next.next = node(3);\n// TODO: traverse from head, collecting values and their sum\nconsole.log(head.value);",
    "linked-lists",
    "intermediate",
    25,
    "function node(v) {\n  return { value: v, next: null };\n}\nlet head = node(1);\nhead.next = node(2);\nhead.next.next = node(3);\nlet cur = head;\nlet sum = 0;\nconst values = [];\nwhile (cur !== null) {\n  values.push(cur.value);\n  sum = sum + cur.value;\n  cur = cur.next;\n}\nconsole.log(sum);\nconsole.log(values);",
    [{ type: "output-equals", expected: [6, [1, 2, 3]] }],
    [
      "Advance the cursor every step: cur = cur.next, or the loop never ends.",
      "The list ends when cur.next is null, i.e. cur becomes null after the last node.",
    ],
  ],
  [
    "subsets-backtracking",
    "Subsets (Backtracking)",
    "Generate every subset of [1, 2] using the classic include/exclude backtracking pattern:\n\n1. At index i, INCLUDE arr[i]: push it, recurse with i + 1.\n2. Undo the choice (pop) — backtrack.\n3. EXCLUDE arr[i]: recurse again with i + 1.\n4. At i === arr.length, copy the current path into the output.\n\nExpected output:\n4\n[[1,2],[1],[2],[]]\n\nOpen the Call tree view: each node is one pass, labelled with its i and cur values.",
    "function subsets(arr, i, cur, out) {\n  if (i === arr.length) {\n    out.push(cur.slice());\n    return;\n  }\n  cur.push(arr[i]);\n  subsets(arr, i + 1, cur, out);\n  cur.pop();\n  // TODO: the exclude branch — recurse again without arr[i]\n}\nlet out = [];\nsubsets([1, 2], 0, [], out);\nconsole.log(out.length);\nconsole.log(JSON.stringify(out));",
    "backtracking",
    "advanced",
    40,
    "function subsets(arr, i, cur, out) {\n  if (i === arr.length) {\n    out.push(cur.slice());\n    return;\n  }\n  cur.push(arr[i]);\n  subsets(arr, i + 1, cur, out);\n  cur.pop();\n  subsets(arr, i + 1, cur, out);\n}\nlet out = [];\nsubsets([1, 2], 0, [], out);\nconsole.log(out.length);\nconsole.log(JSON.stringify(out));",
    [{ type: "output-equals", expected: [4, "[[1,2],[1],[2],[]]"] }],
    [
      "push → recurse → pop is the backtracking rhythm: undo before trying the next choice.",
      "Copy cur with slice() at the leaf — pushing cur itself would alias every result to the same array.",
    ],
  ],
  [
    "bubble-sort",
    "Bubble Sort",
    'Sort [5, 2, 9, 1, 7] into ascending order with bubble sort: repeatedly swap adjacent out-of-order pairs so the largest unsorted value "bubbles" to the end of each pass.\n\nExpected output:\n[1, 2, 5, 7, 9]\n\nSwap arr[j] and arr[j + 1] through a temporary variable when arr[j] > arr[j + 1].',
    "let arr = [5, 2, 9, 1, 7];\nfor (let i = 0; i < arr.length; i = i + 1) {\n  for (let j = 0; j < arr.length - 1 - i; j = j + 1) {\n    if (arr[j] > arr[j + 1]) {\n      // TODO: swap arr[j] and arr[j + 1] using a temp variable\n    }\n  }\n}\nconsole.log(arr);",
    "arrays",
    "intermediate",
    25,
    "let arr = [5, 2, 9, 1, 7];\nfor (let i = 0; i < arr.length; i = i + 1) {\n  for (let j = 0; j < arr.length - 1 - i; j = j + 1) {\n    if (arr[j] > arr[j + 1]) {\n      const temp = arr[j];\n      arr[j] = arr[j + 1];\n      arr[j + 1] = temp;\n    }\n  }\n}\nconsole.log(arr);",
    [{ type: "output-equals", expected: [[1, 2, 5, 7, 9]] }],
    [
      "A swap needs a temp: temp = arr[j]; arr[j] = arr[j+1]; arr[j+1] = temp.",
      "The inner bound arr.length - 1 - i shrinks each pass because the sorted tail is done.",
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
