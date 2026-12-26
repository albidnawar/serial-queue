import { z } from "zod";

const customerName = z
  .string("Enter the customer's name.")
  .trim()
  .min(1, "Enter the customer's name.")
  .max(60, "Keep the name under 60 characters.");
const serviceId = z.string("Choose a service.").min(1, "Choose a service.").max(40);

export const newTicket = z.discriminatedUnion("type", [
  z.object({ type: z.literal("WALK_IN"), customerName, serviceId }),
  z.object({
    type: z.literal("APPOINTMENT"),
    customerName,
    serviceId,
    time: z
      .string("Choose the appointment time.")
      .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Choose the appointment time."),
  }),
]);
export type NewTicket = z.infer<typeof newTicket>;

export const ticketId = z.uuid("That ticket was not found.");
