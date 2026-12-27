/**
 * Descendant views: every descendant of the great-grandparents' parents, with
 * their spouses, down to the living. Built at request time from the Family
 * tree (`tree/tree.gramps.xml`), which names living people; nothing here is
 * written into the repo.
 */

export interface DescendantPerson {
	id: string;
	name: string;
	/** "1931–2022", "b. 1966" or "" */
	years: string;
	living: boolean;
	born: string;
	died: string;
	/** On the way down from the couple to the Home Person. */
	onPath: boolean;
	isHome: boolean;
	/** The full life story is written (Life story tag in Gramps). */
	lifeStory: boolean;
	/** Person key, for people with a page (everyone but the living). */
	href: string | null;
}

export interface DescendantUnion {
	spouse: DescendantPerson | null;
	marriage: string;
	children: DescendantNode[];
}

export interface DescendantNode {
	person: DescendantPerson;
	adopted: boolean;
	/** Already drawn earlier in this couple's tree (cousin marriages, loops). */
	repeat: boolean;
	unions: DescendantUnion[];
	/** Set when this person's children are drawn in another section. */
	childrenNote: string;
	/** Lower-case names of everyone in this branch, for search. */
	names: string;
}

/** One great-grandparent's section, starting at their parents. */
export interface DescendantBranch {
	label: string;
	/** Line colour token, as in `--line-${line}`. */
	line: string;
	subtitle: string;
	roots: DescendantNode[];
}

export interface DescendantGroup {
	id: string;
	name: string;
	note: string;
	branches: DescendantBranch[];
}

export type DescendantsData =
	| { available: false }
	| {
			available: true;
			people: number;
			living: number;
			builtAt: string;
			groups: DescendantGroup[];
	  };
