import {
	BookOpen,
	Briefcase,
	Church,
	Heart,
	HeartCrack,
	Landmark,
	type LucideIcon,
	ScrollText,
	Ship,
	Swords,
} from "lucide-react";
import { ChainIcon } from "~/components/person-badges.tsx";

/** The icon, colour and short name of each kind of event. */
export const EVENT_LOOK: Record<
	string,
	{ icon: LucideIcon | typeof ChainIcon; tone: string; label?: string }
> = {
	Marriage: { icon: Heart, tone: "text-review" },
	Divorce: { icon: HeartCrack, tone: "text-muted" },
	Immigration: { icon: Ship, tone: "text-immigrant", label: "Arrived" },
	Arrival: { icon: Ship, tone: "text-immigrant", label: "Arrived" },
	Emigration: { icon: Ship, tone: "text-immigrant", label: "Left" },
	Departure: { icon: Ship, tone: "text-immigrant", label: "Sailed" },
	"Military Service": { icon: Swords, tone: "text-war", label: "Service" },
	Ordination: { icon: Church, tone: "text-clergy", label: "Ordained" },
	"Slave schedule": {
		icon: ChainIcon,
		tone: "text-enslaver",
		label: "Enslaved",
	},
	Education: { icon: BookOpen, tone: "text-ink", label: "School" },
	Occupation: { icon: Briefcase, tone: "text-ink", label: "Work" },
	Land: { icon: Landmark, tone: "text-ink", label: "Land" },
	Property: { icon: Landmark, tone: "text-ink", label: "Land" },
	Probate: { icon: ScrollText, tone: "text-muted", label: "Probate" },
	Will: { icon: ScrollText, tone: "text-muted", label: "Will" },
};
