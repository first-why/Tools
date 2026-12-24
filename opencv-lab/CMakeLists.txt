cmake_minimum_required(VERSION 3.18)
project(OpenCVLab VERSION 1.1.0 LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_CXX_EXTENSIONS OFF)
set(CMAKE_AUTOMOC ON)
set(CMAKE_AUTORCC ON)
if(MSVC)
    add_compile_options(/utf-8 /permissive- /Zc:__cplusplus /W4)
    add_compile_definitions(NOMINMAX)
else()
    add_compile_options(-Wall -Wextra -Wpedantic)
endif()

find_package(QT NAMES Qt6 Qt5 REQUIRED COMPONENTS Widgets Concurrent)
find_package(Qt${QT_VERSION_MAJOR} REQUIRED COMPONENTS Widgets Concurrent)
find_package(OpenCV 4.5 REQUIRED COMPONENTS core imgproc features2d)

if(QT_VERSION_MAJOR EQUAL 5 AND Qt5Core_VERSION VERSION_LESS 5.15)
    message(FATAL_ERROR "Qt 5.15 or newer is required")
endif()

set_property(DIRECTORY APPEND PROPERTY CMAKE_CONFIGURE_DEPENDS src/kernels.h)
file(READ "${CMAKE_CURRENT_SOURCE_DIR}/src/kernels.h" KERNELS)
# Split raw literals at function boundaries to stay below MSVC's 16 KiB
# limit per literal. Adjacent literals concatenate without changing the text.
string(REPLACE "inline cv::Mat" ")cvsrc\"\nR\"cvsrc(inline cv::Mat" KERNELS "${KERNELS}")
configure_file(src/kernels.in "${CMAKE_CURRENT_BINARY_DIR}/kernel_text.h" @ONLY)

add_library(workbench STATIC
    resources/controls.qrc
    src/ui.cpp
    src/algorithms.cpp
    src/demo.cpp
    src/inspection.cpp
    src/inspectionview.cpp
    src/report.cpp
    src/inspectionpage.cpp
    src/guide.cpp
    src/floweditor.cpp
    src/preview.cpp
    src/window.cpp
)
target_include_directories(workbench PUBLIC src PRIVATE "${CMAKE_CURRENT_BINARY_DIR}")
target_link_libraries(workbench PUBLIC Qt${QT_VERSION_MAJOR}::Widgets Qt${QT_VERSION_MAJOR}::Concurrent)
target_include_directories(workbench SYSTEM PUBLIC ${OpenCV_INCLUDE_DIRS})
target_link_libraries(workbench PUBLIC ${OpenCV_LIBS})

add_executable(OpenCVLab WIN32 src/main.cpp)
if(WIN32)
    target_include_directories(${PROJECT_NAME} PRIVATE resources)
    target_sources(OpenCVLab PRIVATE resources/app.rc)
endif()
target_link_libraries(OpenCVLab PRIVATE workbench)
install(TARGETS OpenCVLab RUNTIME DESTINATION .)

include(CTest)
if(BUILD_TESTING)
    find_package(Qt${QT_VERSION_MAJOR} REQUIRED COMPONENTS Test)
    option(OPENCVLAB_VALIDATE_EXPORTS "Compile and verify exported C++ functions (requires native build and runtime DLLs on PATH)" OFF)
    if(OPENCVLAB_VALIDATE_EXPORTS)
        add_executable(ExportCheckGenerator tests/export_check.cpp)
        target_link_libraries(ExportCheckGenerator PRIVATE workbench)
        add_custom_command(OUTPUT "${CMAKE_CURRENT_BINARY_DIR}/generated.cpp"
            COMMAND ExportCheckGenerator "${CMAKE_CURRENT_BINARY_DIR}/generated.cpp"
            DEPENDS ExportCheckGenerator VERBATIM)
        add_executable(CompareExports "${CMAKE_CURRENT_BINARY_DIR}/generated.cpp")
        target_link_libraries(CompareExports PRIVATE workbench)
        add_test(NAME CompareExports COMMAND CompareExports)
    endif()
    add_executable(OpenCVLabTests tests/tests.cpp)
    target_link_libraries(OpenCVLabTests PRIVATE workbench Qt${QT_VERSION_MAJOR}::Test)
    add_test(NAME OpenCVLabTests COMMAND OpenCVLabTests)
    set_tests_properties(OpenCVLabTests PROPERTIES ENVIRONMENT "QT_QPA_PLATFORM=offscreen")
endif()
