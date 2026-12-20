// Brand and operator facts: one shared file (config/site.json) read by the
// frontend, the backend, emails and structured data.
import site from "../../../config/site.json";

export const SITE = site;
export const BRAND_NAME = site.brand_name;
export const TAGLINE = site.tagline;
export const CONTACT_EMAIL = site.contact_email;
export const OPERATOR = site.operator;
export const OPERATOR_LINE = `${site.brand_name} is operated by ${site.operator.legal_name}, ${site.operator.address_line}`;
