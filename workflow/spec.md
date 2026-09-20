# Spec: UI Optimization

## 1. Unified CSS Variable System

### Requirement: CSS Variable Consolidation

The system SHALL use a single CSS variable palette in shared.css as the source of truth.

- **Scenario: Variable Inheritance**
  - **Given** popup or options page loads
  - **When** CSS variables are referenced
  - **Then** all variables SHALL resolve from shared.css
  
- **Scenario: Theme Application**
  - **Given** user selects theme in options
  - **When** popup is opened
  - **Then** theme applies consistently via shared applyTheme()

## 2. Confirmation Modal

### Requirement: Destructive Action Confirmation

- **Scenario: Clear Data**
  - **Given** user clicks Clear Data
  - **When** no confirmation given
  - **Then** modal appears with warning, requires explicit confirm/cancel

## 3. Toast Notifications

### Requirement: User Feedback Toasts

- **Scenario: Action Feedback**
  - **Given** action completes (export/import/save)
  - **Then** toast appears, auto-dismisses after 3 seconds

- **Scenario: Toast Types**
  - **Given** different feedback needed
  - **Then** support success (green), error (red), info (blue)

## 4. Loading Indicators

### Requirement: Async Operation Feedback

- **Scenario: Export Progress**
  - **Given** user clicks Export
  - **Then** loading indicator shown, button disabled

- **Scenario: Import Progress**
  - **Given** user selects file
  - **Then** loading indicator shown during processing