import type {
  ContactMessageResponse,
  CreateContactInput,
} from "@jsflow/shared";

import { apiRequest } from "./Client";

export const submitContactApi = async (
  payload: CreateContactInput,
): Promise<ContactMessageResponse> =>
  apiRequest<ContactMessageResponse>("/contact", {
    method: "POST",
    body: JSON.stringify(payload),
  });
