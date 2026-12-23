import 'claude-code';

declare module 'claude-code' {
	interface McpToolInputs {
		'mcp__better-memory__answer_instruction_proposal': {id: string; answer: 'accepted' | 'declined'};
		'mcp__better-memory__write_entry': {
			name?: unknown;
			type?: unknown;
			description?: unknown;
			fact?: unknown;
			anchors?: unknown;
		};
		'mcp__better-memory__remove_entry': {name?: unknown; reason?: unknown};
	}
}

declare global {
	/** The module environment has these methods; the `es2023` library Claude Code type-checks a mod against lacks them. */
	interface Uint8ArrayConstructor {
		fromBase64(base64: string): Uint8Array<ArrayBuffer>;
	}

	interface Uint8Array {
		toBase64(): string;
	}
}
