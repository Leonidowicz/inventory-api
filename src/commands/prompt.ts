import { createInterface } from "node:readline";
import { Writable } from "node:stream";
import { UserError } from "../user-error.js";

/**
 * Asks questions in the terminal. When input is not an interactive terminal, reads the answers
 * line by line instead.
 */
export function openPrompt() {
  const interactive = process.stdin.isTTY === true;
  let hidden = false;
  // In an interactive terminal readline itself shows what is typed, so hiding means not writing.
  const output = new Writable({
    write(chunk, _encoding, done) {
      if (!hidden) {
        process.stdout.write(chunk);
      }
      done();
    },
  });
  const readline = createInterface({
    input: process.stdin,
    output,
    terminal: interactive,
    crlfDelay: Infinity,
    historySize: 0, // Otherwise the Up key would bring back earlier answers.
  });
  // Unlike `readline.question`, this keeps lines that arrive before they are asked for.
  const lines = readline[Symbol.asyncIterator]();

  async function ask(question: string, options = { hidden: false }): Promise<string> {
    if (interactive) {
      readline.setPrompt(question);
      readline.prompt();
    } else {
      process.stdout.write(`${question}\n`);
    }
    hidden = options.hidden;
    const line = await lines.next();
    hidden = false;
    if (interactive && options.hidden) {
      process.stdout.write("\n"); // The Enter key was hidden too.
    }
    if (line.done) {
      // Input ended, or Ctrl+C was pressed.
      throw new UserError("Cancelled: not all questions were answered");
    }
    return line.value;
  }

  return { ask, close: () => readline.close() };
}
