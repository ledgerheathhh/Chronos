## ADDED Requirements

### Requirement: Unified CSS Variable System

The system SHALL use a single CSS variable palette shared across all UI pages to ensure visual consistency.

#### Scenario: Variable Inheritance

- **Given** the extension is loaded in popup or options page
- **When** CSS variables are referenced
- **Then** all variables SHALL resolve from shared.css as the single source of truth
- **And** popup.css and options.css SHALL NOT redefine variables already defined in shared.css

#### Scenario: Theme Consistency

- **Given** a user selects a theme (light/dark/system) in options
- **When** the popup is opened
- **Then** the theme SHALL be applied consistently using shared applyTheme() logic

### Requirement: Confirmation Modal for Destructive Actions

The system SHALL require user confirmation before executing destructive operations.

#### Scenario: Clear Data Confirmation

- **Given** a user clicks "Clear Data" button in options
- **When** no confirmation has been given
- **Then** a modal dialog SHALL appear with clear warning message
- **And** the user MUST explicitly confirm or cancel the action
- **And** data SHALL only be cleared after explicit confirmation

### Requirement: Toast Notifications

The system SHALL provide animated toast notifications for user feedback.

#### Scenario: Action Feedback

- **Given** a user completes an action (export, import, save settings)
- **When** the action succeeds or fails
- **Then** a toast notification SHALL appear with appropriate message
- **And** the toast SHALL auto-dismiss after 3 seconds
- **And** multiple toasts SHALL stack properly

#### Scenario: Toast Types

- **Given** different types of user feedback needed
- **When** a toast is triggered
- **Then** it SHALL support success (green), error (red), and info (blue) variants

### Requirement: Loading Indicators

The system SHALL show loading indicators during async operations.

#### Scenario: Export Progress

- **Given** a user clicks Export button
- **When** data is being prepared for download
- **Then** a loading indicator SHALL be displayed
- **And** the button SHALL be disabled during the operation

#### Scenario: Import Progress

- **Given** a user selects a file to import
- **When** data is being processed
- **Then** a loading indicator SHALL be displayed
- **And** the user SHALL receive feedback on completion or failure