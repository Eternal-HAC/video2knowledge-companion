import { fetchTranscript } from "src/youtube/fetch";
import type { HttpRequest } from "src/youtube/http";
import { YouTubeTranscriptError } from "src/youtube/types";

const video = "https://youtu.be/dQw4w9WgXcQ";
const en = {
	languageCode: "en",
	baseUrl: "https://www.youtube.com/api/timedtext?lang=en",
};
const zh = {
	languageCode: "zh-Hans",
	baseUrl: "https://www.youtube.com/api/timedtext?lang=zh",
};

function fakePlayer(body: unknown) {
	const request = jest.fn(async (req: HttpRequest) =>
		req.method === "POST"
			? JSON.stringify(body)
			: '<text start="1.5" dur="2">Hello &#x4E16;&#30028;</text>',
	);
	return { request };
}

function player(captionTracks: unknown, title: unknown = "A &amp; B &#65;") {
	return fakePlayer({
		videoDetails: { title },
		captions: { playerCaptionsTracklistRenderer: { captionTracks } },
	});
}

it.each([
	["en", en],
	["zh", zh],
	["en-US", en],
	["fr", zh],
] as const)(
	"chooses a valid track for %s and parses the title and lines",
	async (lang, expected) => {
		const http = player([null, { languageCode: 4 }, zh, en]);
		await expect(fetchTranscript(video, http, { lang })).resolves.toEqual({
			title: "A & B A",
			lines: [{ text: "Hello 世界", offset: 1500, duration: 2000 }],
		});
		expect(http.request.mock.calls[1][0].url).toBe(expected.baseUrl);
	},
);

it.each(
	[
		null,
		{},
		[],
		[null],
		[{ languageCode: "en", baseUrl: 7 }],
		[{ ...en, baseUrl: "http://www.youtube.com/api/timedtext" }],
		[{ ...en, baseUrl: "https://youtube.com.example.org/api/timedtext" }],
		[{ ...en, baseUrl: "https://name@www.youtube.com/api/timedtext" }],
		[{ ...en, baseUrl: "https://127.0.0.1:8000/api/health" }],
	].map((tracks) => ({ tracks })),
)("does not fetch malformed or off-site tracks %#", async ({ tracks }) => {
	const http = player(tracks);
	await expect(fetchTranscript(video, http)).rejects.toThrow("No captions");
	expect(http.request).toHaveBeenCalledTimes(1);
});

it("uses a safe title if video details are malformed", async () => {
	await expect(
		fetchTranscript(video, player([en], {})),
	).resolves.toMatchObject({ title: "Unknown" });
});

it.each(["LOGIN_REQUIRED", "UNPLAYABLE", "ERROR"])(
	"handles player failure %s without echoing upstream details",
	async (status) => {
		const http = fakePlayer({
			playabilityStatus: { status, reason: "private server details" },
		});
		await expect(fetchTranscript(video, http)).rejects.toThrow(
			/requires login|unplayable|unavailable/,
		);
		expect(http.request).toHaveBeenCalledTimes(1);
	},
);

it("does not expose an invalid response or transport detail", async () => {
	for (const request of [
		async () => "private metadata",
		async () => {
			throw new Error("private metadata");
		},
	]) {
		const result = fetchTranscript(video, { request });
		await expect(result).rejects.toBeInstanceOf(YouTubeTranscriptError);
		await expect(result).rejects.not.toThrow("private");
	}
});
