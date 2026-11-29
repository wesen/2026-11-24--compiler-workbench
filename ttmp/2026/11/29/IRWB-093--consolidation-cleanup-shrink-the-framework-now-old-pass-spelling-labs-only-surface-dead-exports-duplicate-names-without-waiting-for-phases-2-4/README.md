# Consolidation cleanup: shrink the framework now (old pass spelling, labs-only surface, dead exports, duplicate names) without waiting for phases 2-4

This is the document workspace for ticket IRWB-093.

## Structure

- **design/**: Design documents and architecture notes
- **reference/**: Reference documentation and API contracts
- **playbooks/**: Operational playbooks and procedures
- **scripts/**: Utility scripts and automation
- **sources/**: External sources and imported documents
- **various/**: Scratch or meeting notes, working notes
- **archive/**: Optional space for deprecated or reference-only artifacts

## Getting Started

Use docmgr commands to manage this workspace:

- Add documents: `docmgr doc add --ticket IRWB-093 --doc-type design-doc --title "My Design"`
- Import sources: `docmgr import file --ticket IRWB-093 --file /path/to/doc.md`
- Update metadata: `docmgr meta update --ticket IRWB-093 --field Status --value review`
