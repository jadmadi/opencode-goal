// A new /goal can race an in-flight judge evaluation. The newest requested
// condition must win, never be overwritten by the older evaluation.
import { mock } from "bun:test";
import { assert, choice, host, test } from "@anomaly/tear/mbt";

mock.module("@opencode/plugin", () => ({
  Plugin: { define: <T>(value: T): T => value },
}));
const goalModule = await import("./goal.ts");
const plugin = goalModule.default;

type Act = { op: "set"; condition: string } | { op: "event" } | { op: "status" };
type Reply = { ok: boolean; message?: string };
interface Snap { condition?: string; status?: string; continuations?: number }
interface State { condition: string }

const goalHost = host<
  { store: Map<string, any>; commands: any[]; ctx: any },
  Act,
  Reply,
  Snap
>({
  async open() {
    const store = new Map<string, any>();
    const commands: any[] = [];
    store.set("goal/ses_1", { condition: "old", status: "active", continuations: 0, max: 5 });
    const ctx: any = {
      location: { directory: "/work", project: { id: "p" } },
      storage: {
        get: async (key: string) => {
          await Promise.resolve();
          return store.get(key);
        },
        set: async (key: string, value: unknown) => {
          await Promise.resolve();
          store.set(key, structuredClone(value));
        },
        remove: async (key: string) => void store.delete(key),
      },
      session: {
        context: async () => [{ role: "user" }],
        get: async () => ({ model: { providerID: "test", id: "m" } }),
        prompt: async () => {},
      },
      experimental: {
        generate: {
          text: async () => {
            await Promise.resolve();
            await Promise.resolve();
            return { text: "MET: no\nREASON: keep going" };
          },
        },
      },
      command: { transform: (cb: any) => cb({ add: (definition: any) => commands.push(definition) }) },
      event: { subscribe: () => ({ [Symbol.asyncIterator]: async function* () {} }) },
    };
    await (plugin as any).setup(ctx);
    return { store, commands, ctx };
  },
  async act(app, action) {
    if (action.op === "set") {
      const command = app.commands.find((entry) => entry.name === "goal");
      try {
        await command.execute({ sessionID: "ses_1", prompt: { text: action.condition } });
        return { ok: true };
      } catch (error) {
        return { ok: false, message: String(error) };
      }
    }
    if (action.op === "event") {
      await goalModule.handleEvent(app.ctx, {
        type: "session.execution.succeeded",
        data: { sessionID: "ses_1" },
        location: { directory: "/work" },
      });
      return { ok: true };
    }
    return { ok: true };
  },
  observe(app) {
    const goal = app.store.get("goal/ses_1");
    return goal ? { condition: goal.condition, status: goal.status, continuations: goal.continuations } : {};
  },
});

export default test<Act, State, { goal: typeof goalHost }>({
  id: "goal-set-vs-judge",
  description: "setting a goal while its judge is in flight keeps the new goal",
  maxSteps: 6,
  concurrency: 2,
  hosts: { goal: goalHost },
  state: () => ({ condition: "old" }),
  choices(w) {
    return [
      choice<Act>({ op: "set", condition: w.state.condition === "new" ? "newer" : "new" }, 2),
      ...(w.snapshots.goal.condition ? [choice<Act>({ op: "event" }, 2)] : []),
      choice<Act>({ op: "status" }),
    ];
  },
  act(w, a) {
    w.hosts.goal.send(a);
  },
  reply(w, sent, reply) {
    const r = reply as Reply;
    assert(r.ok, "goal-action-ok", r.message ?? "");
    if (sent.action.op === "set") w.state.condition = sent.action.condition;
  },
  check(w) {
    assert(
      w.snapshots.goal.condition === w.state.condition,
      "latest-goal-wins",
      `expected ${w.state.condition}, stored ${w.snapshots.goal.condition} (${w.snapshots.goal.status})`,
    );
  },
});
