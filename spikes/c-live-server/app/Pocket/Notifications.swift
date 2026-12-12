import UserNotifications

enum Notifications {
  static func registerCategory() {
    let category = UNNotificationCategory(identifier: "POCKET_VIEW", actions: [], intentIdentifiers: [])
    UNUserNotificationCenter.current().setNotificationCategories([category])
  }
}
