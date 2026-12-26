"use server";

import { z } from "zod";
import { newTicket, ticketId } from "@/lib/input";
import * as queue from "@/lib/queue-service";

export type ActionResult =
  | { ok: true; message: string; ticket?: { id: string; token: string } }
  | { ok: false; message: string; field?: string };

async function run(change: () => Promise<{ message: string }>): Promise<ActionResult> {
  try {
    return { ok: true, message: (await change()).message };
  } catch (error) {
    return failure(error);
  }
}

function failure(error: unknown): ActionResult {
  if (error instanceof queue.QueueError) return { ok: false, message: error.message };
  if (error instanceof z.ZodError) {
    const [issue] = error.issues;
    return { ok: false, message: issue.message, field: String(issue.path[0] ?? "") };
  }
  console.error(error);
  return { ok: false, message: "That did not save. Check the connection and try again." };
}

export async function addTicketAction(input: unknown): Promise<ActionResult> {
  try {
    const { id, token, message } = await queue.addTicket(newTicket.parse(input));
    return { ok: true, message, ticket: { id, token } };
  } catch (error) {
    return failure(error);
  }
}

export async function callNextAction(expectedCurrentId: unknown) {
  return run(() => queue.callNext(ticketId.nullable().parse(expectedCurrentId)));
}
export async function checkInAction(id: unknown) {
  return run(() => queue.checkIn(ticketId.parse(id)));
}
export async function finishAction(id: unknown) {
  return run(() => queue.finish(ticketId.parse(id)));
}
export async function markMissedAction(id: unknown) {
  return run(() => queue.markMissed(ticketId.parse(id)));
}
export async function returnToQueueAction(id: unknown) {
  return run(() => queue.returnToQueue(ticketId.parse(id)));
}
export async function loadSampleDayAction() {
  return run(() => queue.loadSampleDay());
}
