import { readFileSync, statSync } from "node:fs";
import path from "node:path";
import { gunzipSync } from "node:zlib";
import { XMLParser } from "fast-xml-parser";
import type { GrampsDate } from "~/lib/dates.ts";

export interface GrampsName {
	type: string;
	title: string;
	first: string;
	call: string;
	nick: string;
	surnames: string[];
	suffix: string;
}

export interface GrampsPerson {
	handle: string;
	id: string;
	/** Gramps's Private flag: set on living people, who get no page of their own. */
	private: boolean;
	gender: "M" | "F" | "U";
	names: GrampsName[];
	eventRefs: { handle: string; role: string }[];
	objectHandles: string[];
	childOf: string[];
	parentIn: string[];
	noteHandles: string[];
	citationHandles: string[];
	tags: string[];
	attributes: { type: string; value: string; citationHandles: string[] }[];
}

export interface GrampsFamily {
	handle: string;
	id: string;
	relationship: string;
	father: string | null;
	mother: string | null;
	children: string[];
	/** How each child is tied to the father and to the mother, by child handle. */
	childRelations: Map<string, { father: string; mother: string }>;
	/** Citations on each child's link to this family, by child handle. */
	childCitations: Map<string, string[]>;
	eventHandles: string[];
}

export interface GrampsEvent {
	handle: string;
	id: string;
	type: string;
	date: GrampsDate | null;
	placeHandle: string | null;
	description: string;
	citationHandles: string[];
	noteHandles: string[];
	objectHandles: string[];
}

export interface GrampsPlace {
	handle: string;
	id: string;
	title: string;
	name: string;
	type: string;
	parent: string | null;
	lat: number | null;
	lng: number | null;
}

export interface GrampsObject {
	handle: string;
	id: string;
	src: string;
	mime: string;
	description: string;
	date: GrampsDate | null;
	noteHandles: string[];
}

export interface GrampsNote {
	handle: string;
	type: string;
	text: string;
}

export interface GrampsCitation {
	handle: string;
	page: string;
	/** Gramps confidence, 0 (very low) to 4 (very high); 2 when unset. */
	confidence: number;
	sourceHandle: string | null;
	/** Scans of the record it cites. */
	objectHandles: string[];
}

export interface GrampsSource {
	handle: string;
	title: string;
	author: string;
	publication: string;
}

export interface GrampsTree {
	/** The Home Person. */
	home: string | null;
	/** Where relative media paths start (the repo root). */
	mediaPath: string;
	people: Map<string, GrampsPerson>;
	peopleById: Map<string, GrampsPerson>;
	families: Map<string, GrampsFamily>;
	events: Map<string, GrampsEvent>;
	places: Map<string, GrampsPlace>;
	objects: Map<string, GrampsObject>;
	objectsById: Map<string, GrampsObject>;
	notes: Map<string, GrampsNote>;
	citations: Map<string, GrampsCitation>;
	sources: Map<string, GrampsSource>;
}

const REPEATED = new Set([
	"tag",
	"event",
	"person",
	"family",
	"placeobj",
	"object",
	"note",
	"citation",
	"source",
	"repository",
	"name",
	"surname",
	"eventref",
	"objref",
	"childof",
	"parentin",
	"noteref",
	"citationref",
	"tagref",
	"attribute",
	"childref",
	"placeref",
	"pname",
	"url",
	"address",
	"reporef",
	"personref",
	"style",
	"range",
]);

const parser = new XMLParser({
	ignoreAttributes: false,
	attributeNamePrefix: "",
	textNodeName: "#text",
	parseTagValue: false,
	parseAttributeValue: false,
	trimValues: true,
	isArray: (tagName, _path, _isLeaf, isAttribute) =>
		!isAttribute && REPEATED.has(tagName),
});

type Node = Record<string, unknown>;

function asNode(value: unknown): Node {
	return value && typeof value === "object" && !Array.isArray(value)
		? (value as Node)
		: {};
}

function list(value: unknown): Node[] {
	return Array.isArray(value) ? value.map(asNode) : [];
}

function text(value: unknown): string {
	if (typeof value === "string") return value;
	if (typeof value === "number") return String(value);
	const node = asNode(value);
	return typeof node["#text"] === "string" ? node["#text"] : "";
}

function attr(node: Node, key: string): string {
	return text(node[key]);
}

function links(value: unknown): string[] {
	return list(value)
		.map((ref) => attr(ref, "hlink"))
		.filter(Boolean);
}

function link(value: unknown): string | null {
	return attr(asNode(value), "hlink") || null;
}

function readDate(node: Node): GrampsDate | null {
	const single = asNode(node.dateval);
	if (single.val) {
		return {
			kind: "single",
			value: attr(single, "val"),
			qualifier: attr(single, "type"),
			quality: attr(single, "quality"),
		};
	}
	for (const kind of ["daterange", "datespan"] as const) {
		const span = asNode(node[kind]);
		if (span.start) {
			return {
				kind: kind === "daterange" ? "range" : "span",
				value: attr(span, "start"),
				end: attr(span, "stop"),
				quality: attr(span, "quality"),
			};
		}
	}
	const written = asNode(node.datestr);
	if (written.val) return { kind: "text", value: attr(written, "val") };
	return null;
}

function byHandle<T extends { handle: string }>(items: T[]) {
	return new Map(items.map((item) => [item.handle, item]));
}

function coordinate(value: string) {
	const parsed = Number.parseFloat(value);
	return Number.isFinite(parsed) ? parsed : null;
}

/** Child-link types in Gramps: Birth, Adopted, Stepchild, Foster and so on; Birth when unset. */
function relation(value: string) {
	return value || "Birth";
}

function parseTree(xml: string): GrampsTree {
	const database = asNode(asNode(parser.parse(xml)).database);
	const section = (name: string, child: string) =>
		list(asNode(database[name])[child]);

	const tagNames = new Map(
		section("tags", "tag").map((tag) => [
			attr(tag, "handle"),
			attr(tag, "name"),
		]),
	);

	const people = section("people", "person").map(
		(node): GrampsPerson => ({
			handle: attr(node, "handle"),
			id: attr(node, "id"),
			private: attr(node, "priv") === "1",
			gender: (["M", "F"].includes(text(node.gender))
				? text(node.gender)
				: "U") as GrampsPerson["gender"],
			names: list(node.name).map((name) => ({
				type: attr(name, "type"),
				title: text(name.title),
				first: text(name.first),
				call: text(name.call),
				nick: text(name.nick),
				surnames: (Array.isArray(name.surname) ? name.surname : [])
					.map(text)
					.filter(Boolean),
				suffix: text(name.suffix),
			})),
			eventRefs: list(node.eventref).map((ref) => ({
				handle: attr(ref, "hlink"),
				role: attr(ref, "role") || "Primary",
			})),
			objectHandles: links(node.objref),
			childOf: links(node.childof),
			parentIn: links(node.parentin),
			noteHandles: links(node.noteref),
			citationHandles: [
				...links(node.citationref),
				...list(node.name).flatMap((name) => links(name.citationref)),
			],
			tags: links(node.tagref).map((handle) => tagNames.get(handle) ?? ""),
			attributes: list(node.attribute).map((a) => ({
				type: attr(a, "type"),
				value: attr(a, "value"),
				citationHandles: links(a.citationref),
			})),
		}),
	);

	const families = section("families", "family").map(
		(node): GrampsFamily => ({
			handle: attr(node, "handle"),
			id: attr(node, "id"),
			relationship: attr(asNode(node.rel), "type"),
			father: link(node.father),
			mother: link(node.mother),
			children: links(node.childref),
			childRelations: new Map(
				list(node.childref).map((ref) => [
					attr(ref, "hlink"),
					{
						father: relation(attr(ref, "frel")),
						mother: relation(attr(ref, "mrel")),
					},
				]),
			),
			childCitations: new Map(
				list(node.childref).map((ref) => [
					attr(ref, "hlink"),
					links(ref.citationref),
				]),
			),
			eventHandles: links(node.eventref),
		}),
	);

	const events = section("events", "event").map(
		(node): GrampsEvent => ({
			handle: attr(node, "handle"),
			id: attr(node, "id"),
			type: text(node.type),
			date: readDate(node),
			placeHandle: link(node.place),
			description: text(node.description),
			citationHandles: links(node.citationref),
			noteHandles: links(node.noteref),
			objectHandles: links(node.objref),
		}),
	);

	const places = section("places", "placeobj").map(
		(node): GrampsPlace => ({
			handle: attr(node, "handle"),
			id: attr(node, "id"),
			title: text(node.ptitle),
			name: attr(list(node.pname)[0] ?? {}, "value"),
			type: attr(node, "type"),
			parent: links(node.placeref)[0] ?? null,
			lat: coordinate(attr(asNode(node.coord), "lat")),
			lng: coordinate(attr(asNode(node.coord), "long")),
		}),
	);

	const objects = section("objects", "object").map((node): GrampsObject => {
		const file = asNode(node.file);
		return {
			handle: attr(node, "handle"),
			id: attr(node, "id"),
			src: attr(file, "src"),
			mime: attr(file, "mime"),
			description: attr(file, "description"),
			date: readDate(node),
			noteHandles: links(node.noteref),
		};
	});

	const notes = section("notes", "note").map(
		(node): GrampsNote => ({
			handle: attr(node, "handle"),
			type: attr(node, "type"),
			text: text(node.text),
		}),
	);

	const citations = section("citations", "citation").map(
		(node): GrampsCitation => ({
			handle: attr(node, "handle"),
			page: text(node.page),
			confidence: Number.parseInt(text(node.confidence) || "2", 10),
			sourceHandle: link(node.sourceref),
			objectHandles: links(node.objref),
		}),
	);

	const sources = section("sources", "source").map(
		(node): GrampsSource => ({
			handle: attr(node, "handle"),
			title: text(node.stitle),
			author: text(node.sauthor),
			publication: text(node.spubinfo),
		}),
	);

	const header = asNode(database.header);
	return {
		home: attr(asNode(database.people), "home") || null,
		mediaPath: mediaBase(text(header.mediapath)),
		people: byHandle(people),
		peopleById: new Map(people.map((person) => [person.id, person])),
		families: byHandle(families),
		events: byHandle(events),
		places: byHandle(places),
		objects: byHandle(objects),
		objectsById: new Map(objects.map((object) => [object.id, object])),
		notes: byHandle(notes),
		citations: byHandle(citations),
		sources: byHandle(sources),
	};
}

/** The data repo the site shows : FAMILY_DATA, which `npm start` sets. */
export function dataRoot() {
	const root = process.env.FAMILY_DATA;
	if (!root)
		throw new Error(
			"FAMILY_DATA is not set: start the site with `npm start -- <folder>`",
		);
	return path.resolve(root);
}

/** Media paths in the tree are relative to the data repo's root; the tree's own mediapath header is ignored. */
function mediaBase(_exported: string) {
	return dataRoot();
}

/** The tree (plain Gramps XML; a gzipped export is read too). It names living people. */
export function familyFile() {
	return path.join(dataRoot(), "tree", "tree.gramps.xml");
}

let cache: { modified: number; tree: GrampsTree } | null = null;

/** The Family tree, re-read when the export changes. */
export function loadTree(): GrampsTree {
	const file = familyFile();
	const modified = statSync(file).mtimeMs;
	if (cache?.modified === modified) return cache.tree;
	const raw = readFileSync(file);
	const xml = raw[0] === 0x1f && raw[1] === 0x8b ? gunzipSync(raw) : raw;
	const tree = parseTree(xml.toString("utf8"));
	cache = { modified, tree };
	return tree;
}

/** A media file's path on disk: Gramps keeps them relative to the media base path. */
export function mediaPathOf(tree: GrampsTree, src: string) {
	return path.isAbsolute(src) ? src : path.join(tree.mediaPath, src);
}
