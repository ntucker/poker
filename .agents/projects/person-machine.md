# Person's machine

Work needing the person's computer (local tools) runs there in a Remote Control session
(`start_remote_control`). `list_devices` shows which of their computers can be reached now: use any
that can do the work.

What a thread learns about one computer (its system, what is installed, a trap) goes below, under
that computer's name.

## GLaDOS (Windows)

Android device checks run here, not in the cloud. Start the session in `C:\Users\natma\src`. Its
shell is Git Bash, which rewrites a device path such as `/sdcard/...` into a Windows path, so prefix a
command that names one with `MSYS_NO_PATHCONV=1`. It has no `gh`, so a cloud thread posts
the results to the PR.

1. Clone to `C:/pk` (fetch there when it exists) and check out the PR's head; report the SHA built.
   Not under the session folder: deeper paths hit Windows' 260-character limit during the native build.
2. `yarn install`, then `yarn check:native`, which generates `android/`.
3. That replaces `android/`, so write `android/local.properties` after it:
   `cmake.dir=C:/pk-cmake` (CMake 3.22.1 and ninja 1.13.2),
   `sdk.dir=C:/Users/natma/AppData/Local/Android/Sdk`.
4. `cd android && ./gradlew app:assembleRelease -PreactNativeArchitectures=x86_64`.
5. `adb install` the APK on the running emulator (`adb devices`) and drive it with `uiautomator`.

Git for Windows there has no GitHub sign-in; WSL's `gh` does. Push from WSL:
`wsl -e bash -lc "cd /mnt/c/<repo> && git -c credential.helper= -c credential.helper='!gh auth git-credential' push"`.
The card-model spike in
`C:\Users\natma\src\spikes\cards` has the export scripts for the camera's ONNX and TFLite files.
