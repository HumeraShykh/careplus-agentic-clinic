import type { AvatarId } from "../types/clinic.ts";

export interface PhotoAsset {
  src: string;
  alt: string;
}

export const heroPhoto: PhotoAsset = {
  src: "/images/hero.webp",
  alt: "A physician in a white coat reviews paperwork with a patient during a clinic visit.",
};

export const aboutPhoto: PhotoAsset = {
  src: "/images/about.webp",
  alt: "A clinic reception desk with a glass window, seating nearby, and a directory on the wall.",
};

export const servicePhotos: Record<string, PhotoAsset> = {
  general: {
    src: "/images/services/general.webp",
    alt: "A physician explains imaging on a monitor to a colleague during a consultation.",
  },
  dental: {
    src: "/images/services/dental.webp",
    alt: "A dentist reviews a dental X-ray with a patient seated in the chair.",
  },
  pediatrics: {
    src: "/images/services/pediatrics.webp",
    alt: "A physician sits with a child at a clinic desk during a checkup.",
  },
  gynecology: {
    src: "/images/services/gynecology.webp",
    alt: "A woman physician in a white coat, used to illustrate the gynecology service.",
  },
  lab: {
    src: "/images/services/lab.webp",
    alt: "A scientist works among automated analyzers in a clinical laboratory.",
  },
  dermatology: {
    src: "/images/services/dermatology.webp",
    alt: "A clinician applies a treatment to a patient’s face during a skin visit.",
  },
};

export const doctorPortraits: Record<AvatarId, PhotoAsset> = {
  ayesha: {
    src: "/images/doctors/ayesha.webp",
    alt: "Stock portrait of a woman physician, shown for the fictional Dr. Ayesha Rahman.",
  },
  hassan: {
    src: "/images/doctors/hassan.webp",
    alt: "Stock portrait of a man physician, shown for the fictional Dr. Hassan Qureshi.",
  },
  sara: {
    src: "/images/doctors/sara.webp",
    alt: "Stock portrait of a woman physician, shown for the fictional Dr. Sara Malik.",
  },
  fatima: {
    src: "/images/doctors/fatima.webp",
    alt: "Stock portrait of a woman physician, shown for the fictional Dr. Fatima Noor.",
  },
  omar: {
    src: "/images/doctors/omar.webp",
    alt: "Stock portrait of a man physician, shown for the fictional Dr. Omar Siddiqui.",
  },
  zainab: {
    src: "/images/doctors/zainab.webp",
    alt: "Stock portrait of a woman physician, shown for the fictional Dr. Zainab Ali.",
  },
  bilal: {
    src: "/images/doctors/bilal.webp",
    alt: "Stock portrait of a man physician, shown for the fictional Dr. Bilal Ahmed.",
  },
  hina: {
    src: "/images/doctors/hina.webp",
    alt: "Stock portrait of a woman physician, shown for the fictional Dr. Hina Farooq.",
  },
};

export const galleryPhotos: PhotoAsset[] = [
  {
    src: "/images/gallery/ward.webp",
    alt: "A bright ward with several made hospital beds and privacy curtains.",
  },
  {
    src: "/images/gallery/procedure.webp",
    alt: "An empty, brightly lit procedure room with a surgical light and table.",
  },
  {
    src: "/images/gallery/lab.webp",
    alt: "A researcher looks through a microscope at a laboratory bench.",
  },
  {
    src: "/images/gallery/scans.webp",
    alt: "A clinician reviews dental scan films on a light box.",
  },
];
