/** Thrown inside a change, so that whatever the change has already written is rolled back. */
export class Refusal extends Error {}
