import type { TdsDocument, TdsSection } from '../src/types';

export function isMaterialsSpecificationSection(section: TdsSection): boolean;
export function isProcessSpecificationSection(section: TdsSection): boolean;
export function normalizeMaterialsSpecificationSection(section: TdsSection): TdsSection;
export function normalizeProcessSpecificationSection(section: TdsSection): TdsSection;
export function normalizeTdsDocumentMaterials(document: TdsDocument): TdsDocument;
