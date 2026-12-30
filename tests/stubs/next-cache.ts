// Tests call server actions outside a page request, where Next's real revalidatePath throws. The masthead refresh is
// pinned by reading app/actions.ts (tests/needs-you.test.ts), so here it does nothing.
export const revalidatePath = () => undefined;
