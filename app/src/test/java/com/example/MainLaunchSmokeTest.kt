package com.example

import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.performClick
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36], qualifiers = "w411dp-h891dp-port")
class MainLaunchSmokeTest {

    @get:Rule
    val composeRule = createAndroidComposeRule<MainActivity>()

    @Test
    fun lobbyRendersAndStartsGame() {
        composeRule.waitForIdle()
        composeRule.onNodeWithTag("start_operation_button").assertExists()
        composeRule.onNodeWithTag("start_operation_button").performClick()
        composeRule.waitForIdle()
        composeRule.onNodeWithTag("hud_back_button").assertExists()
    }
}
