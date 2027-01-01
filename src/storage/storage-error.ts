/**
 * Thrown when saved data can't be read, or is too large to save. Its message is written to be
 * shown to the user as-is.
 */
export class StorageError extends Error {
    /**
     * @param message - A user-safe explanation of what went wrong.
     */
    constructor(message: string) {
        super(message);
        this.name = "StorageError";
    }
}
