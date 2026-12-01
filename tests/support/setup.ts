import os from "node:os";
import path from "node:path";
import { loadTestEnv } from "./test-env";

loadTestEnv();

// Violation photos written by tests go to a temporary folder, never the app's storage.
process.env.VIOLATION_PHOTO_DIR = path.join(os.tmpdir(), "smartpark-test-photos");
