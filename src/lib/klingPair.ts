import type { Profile } from "../app/sheet";

export function klingPortraits(profile: Profile) {
  const sheet = profile.visualSheet ?? {};
  const originals = profile.images ?? [];
  return [...new Set([
    sheet["face-front"], originals[0], sheet["face-left-three-quarter"],
    sheet["face-right-three-quarter"], ...originals,
    sheet["face-left-profile"], sheet["face-right-profile"], ...Object.values(sheet),
  ].filter((path): path is string => !!path))].slice(0, 4);
}

export function klingPairImages(first: string[], second: string[], location?: string) {
  const element = ([front, ...angles]: string[]) => ({
    frontal_image_url: front,
    ...(angles.length ? { reference_image_urls: angles.slice(0, 3) } : {}),
  });
  return {
    image_urls: location ? [location] : [first[0], second[0]],
    elements: [element(first), element(second)],
  };
}
